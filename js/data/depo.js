// Kişinin gizli GitHub deposuna otomatik yedek. Anahtar yalnız bu cihazda, uygulama kayıtlarından ayrı bir veritabanında durur;
// yedeğe, hesaba, hata yazısına ya da adrese hiç girmez. İstekler yalnız https://api.github.com adresine gider.
import { exportAll, validate } from './backup.js';

const API = 'https://api.github.com', DOSYA = 'son-yedek.json', EN_BUYUK = 20 * 1024 * 1024, KIRLI = 'oe-depo-kirli';
export const depo = { acik: false, st: null, durum: 'yok', mesaj: '', calisiyor: false }; // yok | tamam | bekliyor | baglanti | anahtar | izin | acikdepo | yokdepo | cakisma | azaldi | buyuk | hata
let store = null, haber = () => { }, z = 0, geri = 0;

/* ---- cihazdaki sır */
const db = () => new Promise((ok, no) => { const r = indexedDB.open('ozel-egitim-depo', 1); r.onupgradeneeded = () => r.result.createObjectStore('d'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const is = async (tur, f) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('d', tur), q = f(t.objectStore('d')); t.oncomplete = () => ok(q?.result); t.onabort = t.onerror = () => no(t.error); }); } finally { d.close(); } };
const oku = () => is('readonly', s => s.get('st')); const yaz = v => is('readwrite', s => s.put(v, 'st'));
const kaydet = async p => { depo.st = { ...depo.st, ...p }; await yaz(depo.st); };
export const kirliMi = () => { try { return localStorage.getItem(KIRLI) === '1'; } catch { return false; } };
const kirli = v => { try { v ? localStorage.setItem(KIRLI, '1') : localStorage.removeItem(KIRLI); } catch { } };

/* ---- istek */
class Hata extends Error { constructor(tur, mesaj) { super(mesaj); this.tur = tur; } }
const MESAJ = {
  baglanti: 'GitHub’a ulaşılamadı. Bağlantı gelince kendiliğinden yeniden denenecek.',
  anahtar: 'GitHub anahtarı kabul etmedi. Yanlış yazılmış, süresi dolmuş ya da iptal edilmiş olabilir.',
  anahtar2: 'Anahtarın artık geçmiyor. Süresi dolmuş ya da iptal edilmiş olabilir; GitHub’da yenisini oluşturup buraya gir.',
  izin: 'Anahtar depoyu görüyor ama yazamıyor. Anahtarın Contents izni “Read and write” olmalı.',
  yokdepo: 'Depo bulunamadı. Adını kontrol et; adı doğruysa anahtara bu depo seçilmemiş demektir.',
  acikdepo: 'Bu depo gizli değil, herkes görebilir. Hiçbir şey yazılmadı. GitHub’da depoyu Private yap ya da gizli bir depo aç.',
  arsiv: 'Bu depo arşivlenmiş, yazılamıyor. Başka bir gizli depo kullan.',
  sinir: 'GitHub çok sık istek geldiğini söyledi. Bir süre sonra kendiliğinden yeniden denenecek.',
  buyuk: 'Yedek 20 MB’ı aştı, GitHub’a gönderilemiyor. Ayarlar’daki “Yedek al” ile dosya olarak sakla.',
  cakisma: 'Depoda bu telefonun bilmediği bir yedek var. Üzerine yazılmadı; ne yapılacağını sen seç.',
  azaldi: 'Bu telefondaki kayıtlar son yedekten çok daha az. Üzerine yazılmadı; ne yapılacağını sen seç.',
  hata: 'GitHub beklenmeyen bir cevap verdi. Kendiliğinden yeniden denenecek.',
};
async function istek(yol, { tok = depo.st.tok, method = 'GET', govde, ham, yokOlur } = {}) {
  let r; const k = new AbortController(), t = setTimeout(() => k.abort(), 60000);
  try {
    r = await fetch(API + yol, { method, signal: k.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + tok, Accept: ham ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(govde ? { 'Content-Type': 'application/json' } : {}) }, body: govde ? JSON.stringify(govde) : undefined });
    if (r.ok) return ham ? await r.text() : await r.json();
  } catch { throw new Hata('baglanti', MESAJ.baglanti); } finally { clearTimeout(t); }
  if (r.status === 404 && yokOlur) return null;
  if (r.status === 401) throw new Hata('anahtar', depo.st?.sonTamam ? MESAJ.anahtar2 : MESAJ.anahtar);
  if (r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(await r.text().catch(() => ''))))) throw new Hata('baglanti', MESAJ.sinir);
  if (r.status === 403) throw new Hata('izin', MESAJ.izin);
  if (r.status === 404) throw new Hata(method === 'GET' ? 'yokdepo' : 'izin', method === 'GET' ? MESAJ.yokdepo : MESAJ.izin);
  if (r.status === 409 || r.status === 422) throw new Hata('yaris', MESAJ.cakisma);
  if (r.status === 413) throw new Hata('buyuk', MESAJ.buyuk);
  throw new Hata('hata', MESAJ.hata);
}
const kok = () => '/repos/' + depo.st.repo;
/** Her yazmadan önce: depo hâlâ gizli mi? */
async function gizliMi(repo = depo.st.repo, tok = depo.st.tok) {
  const r = await istek('/repos/' + repo, { tok });
  if (r.private !== true || (r.visibility && r.visibility !== 'private')) throw new Hata('acikdepo', MESAJ.acikdepo);
  if (r.archived) throw new Hata('izin', MESAJ.arsiv);
  return r;
}
const b64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o); };
const liste = async (yol = '') => { const l = await istek(`${kok()}/contents/${yol}`, { yokOlur: true }); return Array.isArray(l) ? l : []; };
const koy = (yol, metin, sha) => istek(`${kok()}/contents/${yol}`, { method: 'PUT', govde: { message: 'yedek', content: b64(metin), ...(sha ? { sha } : {}) } });
const indir = async yol => { let o; const s = await istek(`${kok()}/contents/${yol}`, { ham: true }); try { o = JSON.parse(s); } catch { throw new Hata('hata', 'Depodaki yedek okunamadı; dosya bozulmuş olabilir. Eski yedeklerden birini dene.'); } return o; };

/* ---- kayıtların özeti */
const ozet = async o => { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(o.data))); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); };
export const kac = o => { const d = o.data || {}, u = x => (Array.isArray(d[x]) ? d[x].length : 0), yol = (d.kv || []).find(r => r.key === 'yol')?.v; return u('topics') + u('cards') + u('attempts') + u('logs') + u('notes') + (yol ? Object.keys(yol).filter(k => k.startsWith('d/')).length : 0); };
const notBoyu = o => (o.data?.notes || []).reduce((n, x) => n + (x.text || '').length, 0);
const gun = t => new Date(t).toLocaleDateString('sv');

/* ---- kurma, ayırma */
export async function kur(s, f) {
  store = s; haber = f; depo.acik = true;
  try { depo.st = await oku() || null; } catch { depo.acik = false; return; }
  if (depo.st) { depo.durum = depo.st.durum || 'tamam'; depo.mesaj = depo.st.mesaj || ''; }
  addEventListener('online', () => planla(2000));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (kirliMi()) yedekle(); } else if (kirliMi()) planla(4000); });
  if (depo.st && kirliMi()) planla(5000);
}
/** Ad biçimi: depo adı, kişi/depo ya da github.com adresi */
async function adCoz(ham, tok) {
  let s = ham.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, ''); const p = s.split('/');
  if (p.length > 2) s = p.slice(0, 2).join('/');
  if (!/^[\w.-]+(\/[\w.-]+)?$/.test(s) || /(^|\/)\.\.?($|\/)/.test(s)) throw new Hata('yokdepo', 'Depo adında yalnız harf, rakam, tire, alt çizgi ve nokta olabilir.');
  if (s.includes('/')) return s; const u = await istek('/user', { tok }); return u.login + '/' + s;
}
export async function baglan(ad, tok) {
  tok = tok.replace(/\s+/g, ''); if (!ad.trim() || !tok) throw new Hata('anahtar', 'Depo adını ve anahtarı yaz.');
  if (!/^[\x21-\x7e]{20,}$/.test(tok)) throw new Hata('anahtar', 'Anahtar eksik ya da yanlış kopyalanmış görünüyor.');
  const eski = depo.st; if (eski) depo.st = null;
  try {
    const repo = await adCoz(ad, tok), r = await gizliMi(repo, tok);
    depo.st = { repo: r.full_name || repo, tok, cihaz: eski?.cihaz || Math.random().toString(36).slice(2, 8), sha: eski?.repo === (r.full_name || repo) ? eski.sha : null, kac: eski?.repo === (r.full_name || repo) ? eski.kac : 0, not: eski?.not || 0, sonTamam: eski?.repo === (r.full_name || repo) ? eski.sonTamam : 0 };
    const l = await liste(), x = l.find(f => f.name === 'OKUBENI.txt');
    await koy('OKUBENI.txt', `Bu gizli depoda özel eğitim uygulamasının yedekleri durur.\nBağlanan son cihaz: ${new Date().toLocaleString('tr-TR')}\n`, x?.sha); // yazma izni burada sınanır
    await kaydet({ durum: 'tamam', mesaj: '' }); depo.durum = 'tamam'; depo.mesaj = ''; kirli(true);
  } catch (h) { depo.st = eski; throw h.tur ? h : new Hata('hata', MESAJ.hata); }
}
export async function ayir() { clearTimeout(z); await is('readwrite', s => s.clear()); depo.st = null; depo.durum = 'yok'; depo.mesaj = ''; kirli(false); }

/* ---- yedekleme */
export function degisti() { if (!depo.acik || !depo.st) return; kirli(true); if (depo.durum === 'tamam' && !depo.calisiyor) planla(Math.max(40000, 180000 - (Date.now() - (depo.st.sonTamam || 0)))); }
export function planla(ms) { if (!depo.acik || !depo.st || /^(cakisma|azaldi|anahtar|izin|acikdepo|yokdepo|buyuk)$/.test(depo.durum)) return; clearTimeout(z); z = setTimeout(() => yedekle(), ms); }
const tekSekme = f => navigator.locks ? navigator.locks.request('oe-depo', { ifAvailable: true }, k => k ? f() : 'mesgul') : f();
const bitir = async (durum, mesaj = '') => { depo.durum = durum; depo.mesaj = mesaj; try { await kaydet({ durum, mesaj }); } catch { } };
/** onay: kullanıcının “üzerine bu telefondakini yaz” seçimi; o zaman uzaktaki yedek önce tarihli bir kopyaya alınır */
export async function yedekle({ onay = false } = {}) {
  if (!depo.acik || !depo.st || depo.calisiyor) return depo.durum; if (navigator.onLine === false) { await bitir('baglanti', MESAJ.baglanti); haber(); return depo.durum; }
  depo.calisiyor = true; clearTimeout(z); haber();
  try {
    await tekSekme(async () => {
      try { const son = await oku(); if (son) depo.st = { ...son }; } catch { } // öteki sekmenin yazdığı
      const isaret = kirliMi(); kirli(false);
      try { await birYedek(onay); geri = 0; } catch (h) { if (isaret || h.tur) kirli(true); throw h; }
    });
  } catch (h) {
    const t = h.tur === 'yaris' ? 'cakisma' : h.tur || 'hata'; await bitir(t, h.tur ? h.message : MESAJ.hata);
    if (t === 'baglanti' || t === 'hata') { geri = Math.min(geri + 1, 6); clearTimeout(z); z = setTimeout(() => yedekle(), 30000 * 2 ** geri); }
  } finally { depo.calisiyor = false; haber(); if (depo.durum === 'tamam' && kirliMi()) planla(180000); }
  return depo.durum;
}
async function birYedek(onay, ikinci) {
  const o = await exportAll(store()), n = kac(o), h = await ozet(o), metin = JSON.stringify(o), st = depo.st;
  if (metin.length > EN_BUYUK) throw new Hata('buyuk', MESAJ.buyuk);
  await gizliMi();
  const l = await liste(), uzak = l.find(f => f.name === DOSYA);
  if (uzak && uzak.sha === st.sha && h === st.ozet) return bitir('tamam');
  if (!uzak && !n) return bitir('tamam'); // boş uygulama boş depoya bir şey yazmaz
  if (!onay) {
    if (uzak && uzak.sha !== st.sha) throw new Hata('cakisma', MESAJ.cakisma);
    const nb = notBoyu(o); if ((st.kac >= 5 && n < st.kac * .7) || (st.not > 400 && nb < st.not * .5)) throw new Hata('azaldi', MESAJ.azaldi);
  }
  const simdi = Date.now(), ad = `eski-yedekler/${gun(simdi).slice(0, 4)}/${gun(simdi)}`;
  if (onay && uzak) { const u = await istek(`${kok()}/contents/${DOSYA}`, { ham: true }); await koy(`${ad}-${new Date(simdi).toTimeString().slice(0, 8).replace(/:/g, '')}-onceki.json`, u); }
  // Günde bir kez tarihli kopya: son yedeğin üstüne yazılsa da eski günler durur
  if (st.gun !== gun(simdi) && n) { try { await koy(`${ad}-${st.cihaz}.json`, metin); } catch (e) { if (e.tur !== 'yaris') throw e; } await kaydet({ gun: gun(simdi) }); }
  let r; try { r = await koy(DOSYA, metin, uzak?.sha); } catch (e) { if (e.tur === 'yaris' && !ikinci) return birYedek(onay, true); throw e; }
  await kaydet({ sha: r.content.sha, ozet: h, kac: n, not: notBoyu(o), sonTamam: simdi, durum: 'tamam', mesaj: '' }); depo.durum = 'tamam'; depo.mesaj = '';
}

/* ---- geri yükleme */
export async function sonYedek() { await gizliMi(); const l = await liste(), f = l.find(x => x.name === DOSYA); if (!f) return null; const o = await indir(DOSYA); return { o, sha: f.sha, kac: kac(o), not: notBoyu(o), ok: validate(o).ok }; }
export async function eskiler() {
  await gizliMi(); const y = (await liste('eski-yedekler')).filter(x => x.type === 'dir').map(x => x.name).sort().reverse(); let l = [];
  for (const k of y.slice(0, 3)) l.push(...(await liste('eski-yedekler/' + k)).filter(x => /\.json$/.test(x.name)).map(x => ({ yol: `eski-yedekler/${k}/${x.name}`, gun: x.name.slice(0, 10), onceki: /-onceki/.test(x.name), kb: Math.max(1, Math.round((x.size || 0) / 1024)) })));
  return l.sort((a, b) => (a.yol < b.yol ? 1 : -1)).slice(0, 60);
}
export const eskiGetir = yol => { if (!/^eski-yedekler\/\d{4}\/[\w.-]+\.json$/.test(yol)) throw new Hata('hata', MESAJ.hata); return indir(yol); };
/** Uzaktaki yedek buraya alındı: artık bu cihaz onu biliyor, sıradaki yedek onun üstüne yazabilir */
export async function alindi({ sha, kac: k, not: n }) { await kaydet({ sha, kac: k, not: n, ozet: '', durum: 'tamam', mesaj: '' }); depo.durum = 'tamam'; depo.mesaj = ''; kirli(true); planla(3000); }
/** İnternet ya da GitHub’daki bir sorun giderildi: yeniden dene */
export async function yenidenDene() { depo.durum = 'tamam'; return yedekle(); }
