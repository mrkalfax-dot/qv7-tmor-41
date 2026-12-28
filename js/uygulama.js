import { ctx, boot, loadState, saveSettings, getKV, putKV, loadSoru, loadTopic, getQuestion, getCard, tstate, setTopicState, introduceCards, gradeCard, todaysCards, dueQuestions, misQuestions, recordAttempt, topicMastery, misTopics, saveNote, opts, gizliMi } from './ctx.js';
import { preview, fmtInterval, startOfDay } from './engine/fsrs.js';
import { exportAll, importAll, validate, guvenlikAl, guvenlikListe } from './data/backup.js';
import { migrate } from './data/migrate.js';
import { startCloud, onLocalWrite, onOtherTab, cloud, syncNow, duringImport } from './data/cloud.js';
import { topicPDF, fileName } from './lib/pdf.js';
import { prepareSave, saveFile } from './lib/save.js';
import { sesVar, sesAc, sesKapat } from './ses.js';
import { yer } from './logo.js';
import { depo, kur as depoKur, baglan, ayir, degisti, yedekle, yenidenDene, sonYedek, eskiler, eskiGetir, alindi, kirliMi, kac as kacKayit } from './data/depo.js';
import { kur, sozler, kat as katA } from './arama.js';
/* Özel eğitim öğrenme uygulaması, arayüz
   Tek fikir: her şey sınıftan gelen bir soruyla başlar, sınıfta denenen bir adımla biter.
   veri/ana.json: harita, yöntemler, vakalar. veri/<soru>.json: o sorunun konuları ve test soruları. */
const $ = (s, k = document) => k.querySelector(s), $$ = (s, k = document) => [...k.querySelectorAll(s)];
const main = $('#icerik'), alt = $('#alt'), yerler = $('#yerler'), kagit = $('#kagit');
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kat = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğışöüâîû]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ş: 's', ö: 'o', ü: 'u', â: 'a', î: 'i', û: 'u' }[c])).replace(/[^a-z0-9]+/g, ' ').trim();
const sayi = n => n.toLocaleString('tr-TR');
const IK = { geri: 'M15 5l-7 7 7 7', ileri: 'M9 5l7 7-7 7', ara: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20', ev: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', tik: 'M5 12.5l4.5 4.5L19 7.5', carpi: 'M6 6l12 12M18 6L6 18', ayar: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.6a2.4 2.4 0 110 4.8 2.4 2.4 0 010-4.8zM8 14.6a2.4 2.4 0 110 4.8 2.4 2.4 0 010-4.8z', liste: 'M5 7h14M5 12h14M5 17h9', harf: 'M3 18L8 6l5 12M5 14h6M15 18l3-8 3 8M16 15.5h4' };
const ik = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${IK[n]}"/></svg>`;
const GUN = 864e5;
const tarih = t => { const g = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / GUN); return g <= 0 ? 'bugün' : g === 1 ? 'dün' : g < 7 ? g + ' gün önce' : new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }); };

/* ---------- Kayıt. Konu, cevap, kart ve notlar ctx'te (eski uygulamayla aynı kayıtlar);
   haftanın sorusu, sıra, denemeler ve görülen yöntemler kv "yol" içinde öğe öğe durur ve hesapla eşitlenir. */
const ANAHTAR = 'oe-yol';
const S = { basladi: false, aktif: null, sira: [], yontem: {}, deneme: [], atolye: {}, yer: null, acik: 'davranis', taslak: {} };
const YEREL = ['acik', 'taslak', 'yer'];
try { const y = JSON.parse(localStorage.getItem(ANAHTAR) || '{}'); for (const k of YEREL) if (y[k]) S[k] = y[k]; } catch { }
const kaydetYerel = () => { try { localStorage.setItem(ANAHTAR, JSON.stringify(Object.fromEntries(YEREL.map(k => [k, S[k]])))); } catch { } };
/* Yalnız değişen öğe yazılır: o sırada başka cihazdan ya da sekmeden gelen kayıt ezilmez */
let sonYol = {}, yaziSira = Promise.resolve();
const kvYaz = (key, f, bos) => (yaziSira = yaziSira.then(async () => putKV(key, f(await getKV(key, bos)))).catch(h => console.error(h)));
const vYaz = (key, ch) => kvYaz(key, r => { const v = { ...r.v }; for (const [k, x] of ch) if (x === undefined) delete v[k]; else v[k] = x; return { v }; }, { v: {} });
function yolV() { const v = {}; if (S.basladi) v['k/basladi'] = 1; if (S.aktif) v['k/aktif'] = S.aktif; if (S.sira.length) v['k/sira'] = S.sira; if (S.yer) v['k/yer'] = S.yer; for (const k in S.yontem) v['y/' + k] = 1; for (const k in S.atolye) v['a/' + k] = S.atolye[k]; for (const d of S.deneme) v['d/' + d.id] = d; return JSON.parse(JSON.stringify(v)); }
function kaydet() { kaydetYerel(); const v = yolV(), ch = []; for (const k of new Set([...Object.keys(v), ...Object.keys(sonYol)])) if (JSON.stringify(v[k]) !== JSON.stringify(sonYol[k])) ch.push([k, v[k]]); if (!ch.length) return; sonYol = v; vYaz('yol', ch); }
async function yolOku() {
  kaydet(); await yaziSira;
  const v = (await getKV('yol', { v: {} })).v || {}; S.basladi = !!(v['k/basladi'] || v['k/aktif']); S.aktif = v['k/aktif'] || null; S.sira = v['k/sira'] || []; S.yer = v['k/yer'] || S.yer; S.yontem = {}; S.atolye = {}; S.deneme = [];
  for (const k in v) { const i = k.slice(2); if (k.startsWith('y/')) S.yontem[i] = 1; else if (k.startsWith('a/')) S.atolye[i] = v[k]; else if (k.startsWith('d/')) S.deneme.push(v[k]); }
  sonYol = yolV();
  K.vaka = new Set((await getKV('caseDone', { ids: [] })).ids); K.liste = (await getKV('checklists', { v: {} })).v || {}; K.ilk = (await getKV('first30', { v: {} })).v || {};
}
const K = { vaka: new Set(), liste: {}, ilk: {} };
const gorunum = () => { const s = ctx.settings, r = document.documentElement; r.dataset.tema = s.gorunum || 'cam'; r.style.setProperty('--olcek', s.fontScale || 1); r.dataset.satir = s.lineHeight || 'normal'; r.dataset.harf = s.letterSpacing ? '1' : '0'; const c = getComputedStyle(r).getPropertyValue('--alan').trim(); $$('meta[name=theme-color]').forEach(m => m.content = c); };
const gorunen = () => A.qs.filter(q => !gizliMi(q.id));

let A = null; const Q = {}, dosya = {};
const yukle = loadSoru;
const denemeler = () => S.deneme.slice().sort((a, b) => b.t - a.t);
/* Her test sorusunun son cevabı; konu başına doğru sayısı buradan çıkar */
let cv = { src: null, n: 0, m: new Map(), t: {} };
function cevaplar() {
  if (cv.src !== ctx.attempts || cv.n > ctx.attempts.length) cv = { src: ctx.attempts, n: 0, m: new Map(), t: {} };
  for (; cv.n < ctx.attempts.length; cv.n++) { const a = ctx.attempts[cv.n]; if (a.skip) continue; const o = cv.m.get(a.q); if (o !== !!a.correct) { cv.t[a.topic] = (cv.t[a.topic] || 0) + (a.correct ? 1 : o ? -1 : 0); cv.m.set(a.q, !!a.correct); } }
  return cv;
}

/* ---------- Bir sorunun nerede olduğu */
const EV = { a: 'Anla', y: 'Yöntem', c: 'Çalış', d: 'Dene' };
const evreler = q => (q.m.length || q.c.length ? ['a', 'y', 'c', 'd'] : ['a', 'c', 'd']);
let varsay = null; const okundu = t => t === varsay || ctx.topicState[t]?.status === 'done';
function durum(q) {
  const dn = S.deneme.filter(d => d.s === q.id && d.sonuc), okunan = q.t.filter(okundu).length, ct = cevaplar().t, dogru = q.t.reduce((n, t) => n + (ct[t] || 0), 0);
  const a = okunan >= Math.ceil(q.t.length / 2), y = !!S.yontem[q.id], c = dogru >= 5 || q.v.some(v => K.vaka.has(v)), d = dn.length > 0;
  return { a, y, c, d, yer: dn.filter(x => x.sonuc === 'iyi').length >= 2, okunan, dogru, get duzey() { return [this.a, this.c, this.d, this.yer].filter(Boolean).length; } };
}
const DUZEY = ['Henüz açılmadı', 'Anladım', 'Alıştırdım', 'Sınıfta denedim', 'Yerleşti'];
/* Sıradaki tek adım: uygulamanın her yerinde aynı hesap */
function siradaki(q) {
  const u = durum(q), acik = S.deneme.find(d => d.s === q.id && !d.sonuc);
  if (acik) return { u: 'nasil-' + q.id, b: 'Nasıl gittiğini yaz', k: acik.ne };
  if (!u.a) { const t = q.t.find(x => !okundu(x)); const kal = q.t.length - u.okunan; return { u: 'k-' + t, b: `${u.okunan ? 'Sırada' : 'İlk konu'}: ${A.topics[t].t}`, k: `Anla aşaması, ${kal} konu kaldı` }; }
  if (evreler(q).includes('y') && !u.y) return q.m.length ? { u: 'y-' + q.m[0], b: 'Yöntemi gör: ' + A.M[q.m[0]].name, k: 'Yöntem aşaması. Sonra Çalış ve Dene kalıyor' } : { u: 's2-' + q.id, b: 'Hazırlık listesine bak', k: 'Yöntem aşaması. Sonra Çalış ve Dene kalıyor' };
  if (!u.c) return q.v.length ? { u: 'v-' + q.v[0], b: 'Vaka: ' + A.V[q.v[0]].title, k: 'Çalış aşaması. Sonra yalnız Dene kalıyor' } : { u: 'p-' + q.id, b: 'Kendini yokla: sekiz soru', k: 'Çalış aşaması. Sonra yalnız Dene kalıyor' };
  if (!u.d) return { u: 's4-' + q.id, b: 'Bu hafta denenecek adımı seç', k: 'Dene, son aşama' };
  if (!u.yer) return { u: 's4-' + q.id, b: 'Bir kez daha, başka bir yerde dene', k: 'İki kez işe yarayınca yerleşmiş sayılır' };
  const n = q.n.map(x => Q[x]).find(x => !durum(x).yer) || Q[q.n[0]];
  return { u: 's1-' + n.id, b: n.q, k: 'Bu soru yerleşti. Yakınındaki soruya geç' };
}

/* Konu bitince ne geliyor: düğmenin yazısı ile yaptığı iş aynı hesaptan çıkar */
function konudanSonra(tid) {
  const q = Q[A.topics[tid].h]; varsay = tid;
  const i = q.t.indexOf(tid), kalan = q.t.filter(t => !okundu(t)), ek = q.t.slice(i + 1).find(t => !okundu(t));
  const o = ek && !durum(q).c ? { u: 'k-' + ek, b: A.topics[ek].t, k: `sonra ${kalan.length} konu daha` } : (x => ({ ...x, k: 'sonra ' + EV[EVRE[parca(x.u)[0]]] + ' aşaması' }))(siradaki(q));
  varsay = null; return o;
}

/* ---------- Yer: düz bir yol. Soru > evre > açılan tek şey. Yoldan sapınca en çok bir yan ziyaret açılır,
   yenisi eskisinin yerine geçer; geri hep bir öncekine, adı söylenen yere götürür. */
let M = [], levha = false; const bu = () => M.at(-1) || { h: 'bugun' };
const parca = h => { const m = String(h).match(/^([a-z0-9]+)-(.+)$/); return m ? [m[1], m[2]] : [h, '']; };
const EVRE = { s1: 'a', k: 'a', o: 'a', s2: 'y', y: 'y', l: 'y', sec: 'y', s3: 'c', v: 'c', a: 'c', p: 'c', pk: 'c', s4: 'd', nasil: 'd', sonra: 'd' };
const SAYFA = { a: 's1', y: 's2', c: 's3', d: 's4' }, evreMi = h => /^s[1-4]-/.test(h), ogeMi = h => /^(k|o|y|l|v|a|p|pk|nasil|sonra)-/.test(h);
const evreAd = k => EV[k] + ' aşaması';
function yerAd(h) {
  const [r, p] = parca(h); if (evreMi(h)) return evreAd(EVRE[r]);
  return { o: () => A.D[p][3], k: () => A.topics[p].t, y: () => A.M[p].name, v: () => A.V[p].title, a: () => A.work[p].title, l: () => A.L[p].title, p: () => 'Kendini yokla', pk: () => 'Kendini yokla', nasil: () => 'Nasıl gitti?', sonra: () => 'Denemenin sonucu' }[r]?.() || { acilis: 'Açılış', bugun: 'Bugün', sorular: 'Sorular', defter: 'Defterim', ara: 'Arama', tekrar: 'Tekrar', ayarlar: 'Ayarlar', yeniden: 'Yeniden sorulanlar', dogrulanacak: 'Doğrulanacak ayrıntılar', hatalar: 'Bildirdiğin hatalar', durumlar: 'Şu an ne yapayım', aranan: 'Bulamadığın aramalar', sec: 'Yöntem seç', yontemler: 'Yöntemler', vakalar: 'Vakalar', atolyeler: 'Atölyeler', listeler: 'Kontrol listeleri', ilk30: 'İlk otuz gün', terimler: 'Terimler', braille: 'Braille yazıcı', dersler: 'Dersler' }[r] || 'Bugün';
}
const ogeSoru = (h, tercih) => { const [r, p] = parca(h); if (evreMi(h) || /^(p|nasil|sonra)$/.test(r)) return p; const f = { o: q => A.D[p][1] === q.id, k: q => q.t.includes(p), pk: q => q.t.includes(p), y: q => q.m.includes(p), v: q => q.v.includes(p), a: q => q.w.includes(p), l: q => q.c.includes(p) }[r]; if (!f) return null; return [tercih, S.aktif].find(i => i && f(Q[i])) || A.qs.find(f).id; };
/* Bir hedefe gidince yolun yeni hâli. ana: sıradaki adım ya da evre düğmesi. */
function yol(h, ana) {
  const on = M.filter(x => !x.q), ev = M.find(x => x.q && evreMi(x.h)), oge = M.find(x => x.q && !evreMi(x.h) && !x.yan), sq = (ev || oge)?.q;
  if (/^(bugun|sorular|defter|acilis)$/.test(h)) return [{ h }];
  if (h === 'sec' && sq) return [...on, ev && { h: 's2-' + sq, q: sq }, { h, q: sq }].filter(Boolean);
  if (!evreMi(h) && !ogeMi(h)) { const k = on[0] || { h: 'bugun' }; return k.h === h ? [k] : [k.h === 'acilis' && S.basladi ? { h: 'bugun' } : k, { h }]; }
  const q = ogeSoru(h, sq); if (!on.length || on[0].h === 'acilis') on[0] = { h: 'bugun' };
  if (evreMi(h)) return [...on, { h, q }];
  if (!sq) return [...on, { h, q }];
  if (oge && !ana && h !== oge.h) return [...on, ev, oge, { h, q: sq, yan: 1 }].filter(Boolean);
  if (q !== sq) return [...on, { h, q }];
  return [...on, ev && { ...(EVRE[parca(ev.h)[0]] === EVRE[parca(h)[0]] ? ev : { h: SAYFA[EVRE[parca(h)[0]]] + '-' + q, q }) }, h === oge?.h ? oge : { h, q }].filter(Boolean);
}
const sakla = () => { try { sessionStorage.setItem(ANAHTAR + '-yol', JSON.stringify(M)); } catch { } };
let bekleyen = null;
function geriSar(n, is) { bekleyen = is; const z = is; history.go(n); setTimeout(() => { if (bekleyen === z) { bekleyen = null; levha = false; kagit.close(); history.replaceState({ d: M.length - 1 }, '', '#' + bu().h); z(); } }, 700); }
function git(h, ana) {
  if (!gecerli(...parca(h))) h = 'bugun';
  yerTut(); notlariYaz(); sesKapat(); const eskiD = M.length - 1 + (levha ? 1 : 0), yeni = yol(h, ana), n = yeni.length - 1, u = '#' + yeni[n].h;
  if (yeni.length === M.length && M.at(-1)?.h !== h) yeni[n].y = 0;
  mesgul = true; $('#duyuru').innerHTML = '';
  const son = () => { M = yeni; sakla(); levha = false; if (kagit.open) kagit.close(); ciz(); };
  if (n < eskiD) return geriSar(n - eskiD, () => { history.replaceState({ d: n }, '', u); son(); });
  if (n === eskiD) history.replaceState({ d: n }, '', u); else for (let i = eskiD + 1; i <= n; i++) history.pushState({ d: i }, '', '#' + yeni[i].h);
  son();
}
const geri = () => { if (M.length > 1) { yerTut(); notlariYaz(); sesKapat(); const n = M.length - 2; geriSar(-1, () => { M = M.slice(0, n + 1); history.replaceState({ d: n }, '', '#' + bu().h); sakla(); ciz(); }); } };
addEventListener('popstate', o => {
  if (bekleyen) { const f = bekleyen; bekleyen = null; levha = false; if (kagit.open) kagit.close(); f(); return; }
  const d = o.state?.d;
  if (levha) { levha = false; kagit.close(); if (d === M.length - 1) return; }
  if (d == null) { const h = decodeURIComponent(location.hash.slice(1)); if (!A || /^(b-|icerik)/.test(h)) return; M = yol(gecerli(...parca(h)) && h ? h : 'bugun'); history.replaceState({ d: M.length - 1 }, '', '#' + bu().h); sakla(); return ciz(); }
  yerTut(); notlariYaz(); sesKapat(); if (d >= M.length) { const h = decodeURIComponent(location.hash.slice(1)); M = yol(gecerli(...parca(h)) ? h : 'bugun'); history.replaceState({ d: M.length - 1 }, '', '#' + bu().h); }
  else { M = M.slice(0, d + 1); if (location.hash !== '#' + bu().h) history.replaceState({ d }, '', '#' + bu().h); }
  sakla(); ciz();
});
try { history.scrollRestoration = 'manual'; } catch { }
/* Kaldığı yer: yan ziyaret değil, asıl yol hatırlanır */
let cizili = false;
function yerTut() {
  if (!cizili || !M.length) return; bu().y = Math.round(scrollY);
  const a = bu().yan ? M.at(-2) : bu(); if (a.q) { S.yer = { q: a.q, h: a.h, y: a.y || 0 }; kaydetYerel(); }
}
const yerSoz = y => { const [r, p] = parca(y.h), q = Q[y.q], ev = evreAd(EVRE[r]); if (r === 'k') return `${ev}, ${q.t.length} konudan ${q.t.indexOf(p) + 1}.`; return ev; };
const donDugme = () => { const a = M.at(-2); return `<div class="altadim"><button data-geri><span><small>Kaldığın yere dön</small>${e(yerAd(a.h))}</span>${ik('geri')}</button></div>`; };
/* Yer çubuğu: sorunun içindeki her ekranda üstte sabit */
function cubuk(say) {
  const b = bu(), q = Q[b.q], as = b.yan ? M.at(-2) : b, ks = EVRE[parca(as.h)[0]], u = durum(q), on = M.at(-2);
  return `<header id="cubuk"><div class="c1${b.yan ? ' yan' : ''}">${on ? `<button data-geri>${ik('geri')}<span>${b.yan ? 'Kaldığın yere dön: ' : ''}${e(yerAd(on.h))}</span></button>` : '<span></span>'}<button data-cik>Sorudan çık</button></div>
  <nav class="c2" aria-label="Sorunun aşamaları">${evreler(q).map(k => { const s = k === ks, t = u[k]; return `<a href="#${SAYFA[k]}-${q.id}" data-ana class="${t ? 'tam ' : ''}${s ? 'bu' : ''}" ${s ? 'aria-current="step"' : ''}><i>${t ? ik('tik') : ''}</i><span>${EV[k]}${s && as.say ? ` ${as.say}` : ''}<span class="gor">${s ? ', buradasın' : ''}${t ? ', tamam' : s ? '' : ', sırada'}</span></span></a>`; }).join('')}</nav></header>`;
}

/* ---------- Ortak parçalar */
const ust = (geriU, geriAd, arasiz) => {
  const b = bu();
  if (b.q) { const q = Q[b.q]; return `<p class="soruadi">${b.yan ? 'Yan konu. Asıl sorun: ' + e(q.q) : evreMi(b.h) ? e(A.areas.find(a => a.id === q.a).t) : e(q.q)}</p>`; }
  const ar = arasiz ? '' : `<a class="kare" href="#ara" aria-label="Ara">${ik('ara')}</a>`;
  return geriU ? `<div class="ust"><button class="geri" data-geri>${ik('geri')}<span>${e(yerAd(M.at(-2)?.h || 'bugun'))}</span></button>${ar}<a class="kare" href="#bugun" aria-label="Bugün ekranı">${ik('ev')}</a></div>` : `<div class="ust kok1"><span class="yer">${e(geriAd)}</span>${ar}<a class="kare" href="#ayarlar" aria-label="Ayarlar ve yedek">${ik('ayar')}</a></div>`;
};
const satir = (u, b, k = '', sag = ik('ileri')) => `<li><a class="s" href="#${u}"><span><b>${e(b)}</b>${k ? `<small>${e(k)}</small>` : ''}</span>${sag}</a></li>`;
const durumIm = t => `<span class="durum${t ? ' tam' : ''}">${t ? ik('tik') : ''}<span class="gor">${t ? 'Tamam' : 'Bekliyor'}</span></span>`;
const seviye = n => `<span class="sv" role="img" aria-label="${DUZEY[n]}">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'v' : ''}"></i>`).join('')}</span>`;
const soruSatir = q => satir('s1-' + q.id, q.q, '', seviye(durum(q).duzey));
function cizgi(q, bu, kisa) {
  const ev = evreler(q), u = durum(q), n = ev.length, y = i => 88 - i * (70 / (n - 1)), x = i => (i + .5) * 100 / n;
  const nk = ev.map((_, i) => `${x(i)},${y(i)}`), tam = ev.map(k => u[k]); let son = -1; while (tam[son + 1]) son++;
  return `<nav class="cizgi${kisa ? ' kisa' : ''}" aria-label="Bu sorunun evreleri"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${nk.join(' ')}"/>${son > 0 ? `<polyline class="gec" points="${nk.slice(0, son + 1).join(' ')}"/>` : ''}</svg>${ev.map((k, i) => `<a href="#s${{ a: 1, y: 2, c: 3, d: 4 }[k]}-${q.id}" class="${tam[i] ? 'tam ' : ''}${k === bu ? 'bu' : ''}" ${k === bu ? 'aria-current="step"' : ''}><span class="nk" style="--y:${y(i) / 100}">${ik('tik')}</span><span class="ad">${EV[k]}<span class="gor">${tam[i] ? ', tamam' : ''}</span></span></a>`).join('')}</nav>`;
}
const adimDugme = a => `<div class="altadim"><a href="#${a.u}" data-ana><span><small>${e(a.k)}</small>${e(a.b)}</span>${ik('ileri')}</a></div>`;
function altYer(bu) { return `<nav class="altyer" aria-label="Ana yerler">${YER.map(([u, a]) => `<a href="#${u}" ${u === bu ? 'aria-current="page"' : ''}>${a}</a>`).join('')}</nav>`; }
const YER = [['bugun', 'Bugün'], ['sorular', 'Sorular'], ['defter', 'Defterim']];
function duyur(s) { const d = $('#duyuru'); d.innerHTML = `<div>${e(s)}</div>`; clearTimeout(duyur.z); duyur.z = setTimeout(() => d.innerHTML = '', 3200); }
function ac(html) { kagit.innerHTML = `<div>${html}<button class="d tam" style="margin-top:18px" data-kapat>Kapat</button></div>`; if (!kagit.open) { kagit.showModal(); levha = true; history.pushState({ d: M.length - 1, l: 1 }, '', '#' + bu().h); } }
kagit.addEventListener('click', o => { if (o.target === kagit || o.target.closest('[data-kapat]')) kapat(); });
const kapat = () => { if (levha) geriSar(-1, () => { }); else kagit.close(); };
kagit.addEventListener('cancel', o => { o.preventDefault(); kapat(); });
/* Metin: boş satır paragraf, "- " madde, "1. " adım */
function metin(s, im) {
  let sn = -1; const dg = () => { sn++; const l = im?.[sn]; return l ? ` <button class="dg" data-dg="${l.join(',')}">doğrulanacak</button>` : ''; };
  return String(s || '').split(/\n\s*\n/).map(b => {
    const l = b.split('\n').map(x => x.trim()).filter(Boolean); let o = '', tip = null, bi = [];
    const bos = () => { if (tip) o += `<${tip}>${bi.map(x => `<li>${x}</li>`).join('')}</${tip}>`; tip = null; bi = []; };
    const num = l.filter(x => /^\d+[.)] /.test(x)).length > 1;
    for (const x of l) { const m = x.match(/^[-•] (.*)/), n = num && x.match(/^\d+[.)] (.*)/); if (m || n) { const t = m ? 'ul' : 'ol'; if (tip !== t) { bos(); tip = t; } bi.push(e((m || n)[1]) + dg()); } else { bos(); o += `<p>${e(x)}${dg()}</p>`; } }
    bos(); return o;
  }).join('');
}

/* ---------- Ekranlar */
const E = {};
const DURUMLAR = [['neden', 'Ders sırasında kendine ya da arkadaşına vuruyor'], ['konusmuyor', 'Hiç konuşmuyor, ne istediğini anlayamıyorum'], ['amac', 'BEP amacı yazacağım, ölçülebilir olmuyor'], ['yavas-okuyor', 'Üçüncü sınıfta ama hece hece okuyor'], ['aile-soyle', 'Veliyle zor bir konuşma yapacağım'], ['genelleme', 'Bende yapıyor, evde yapmıyor']];
E.acilis = () => ({
  tamekran: true, html: `<section class="alan acilis"><div class="ic"><span class="logo">${yer}</span><h1>Sınıfında bugün ne oldu?</h1><p class="buyuk">Bir şey seç ya da kendi sözlerinle yaz. Gerisini o soru açar.</p>
  <a class="sor" href="#ara">${ik('ara')}<span>Örneğin: sırada bekleyemiyor</span></a>
  <ul>${DURUMLAR.map(([i, t]) => `<li><button data-basla="${i}"><span>${e(t)}</span>${ik('ileri')}</button></li>`).join('')}</ul>
  <button class="lnk" data-gez style="margin-top:14px">Önce etrafa bakayım</button></div></section>`
});
const yenidenListe = () => [...new Set([...misQuestions(), ...dueQuestions()])];
function sonrakiTekrar() { const n = Math.min(...Object.values(ctx.cards).filter(c => A.topics[ctx.cardIndex[c.id]]).map(c => c.due || Infinity)); if (!isFinite(n)) return ''; const g = Math.round((startOfDay(n) - startOfDay(Date.now())) / GUN); return g <= 0 ? 'Sıradakiler birazdan gelecek.' : g === 1 ? 'Sıradaki kartlar yarın.' : `Sıradaki kartlar ${g} gün sonra.`; }
const uyari = () => `${depoUyari()}${ctx.storageWarning ? `<section class="serit"><div class="ic"><h2>Kayıt uyarısı</h2><p>${e(ctx.storageWarning)}</p><a class="lnk" href="#ayarlar">Yedek al</a></div></section>` : ''}${yeniSurum ? '<section class="serit"><div class="ic"><p>Uygulamanın yeni sürümü indi.</p><button class="lnk" data-yenile>Yeni sürümü aç</button></div></section>' : ''}`;
E.bugun = () => {
  const q = Q[S.aktif] || Q.neden, y = S.yer && Q[S.yer.q] && gecerli(...parca(S.yer.h)) ? S.yer : null, burada = y?.q === q.id, a = burada ? { u: y.h, b: evreMi(y.h) ? 'Kaldığın yerden devam et' : yerAd(y.h), k: 'Kaldığın yer: ' + yerSoz(y) } : siradaki(q), acik = S.deneme.filter(d => !d.sonuc), sira = S.sira.filter(x => x !== q.id && Q[x]);
  const tk = todaysCards().today.length, ys = yenidenListe().length, bos = !Object.keys(ctx.cards).length;
  return {
    yer: 'bugun', html: `<section class="alan"><div class="ic">${ust('', 'Bugün')}<p style="margin:0 0 6px">Bu haftanın sorusu</p><h1><a href="#s1-${q.id}" style="text-decoration:none">${e(q.q)}</a></h1>${cizgi(q, null)}
    <a class="d ana tam" style="margin-top:22px;justify-content:space-between;text-align:left;border-radius:var(--yv);min-height:66px" href="#${a.u}" ${burada ? 'data-devam' : ''}><span><small style="display:block;font-weight:500">${e(a.k)}</small>${e(a.b)}</span>${ik('ileri')}</a></div></section>
    ${y && !burada ? `<section class="kat"><div class="ic"><h2>Kaldığın yer</h2><ul class="dizi"><li><a class="s" href="#${y.h}" data-devam><span><b>${e(Q[y.q].q)}</b><small>${e(yerSoz(y))}${evreMi(y.h) ? '' : ' ' + e(yerAd(y.h))}</small></span>${ik('ileri')}</a></li></ul></div></section>` : ''}
    <section class="kat"><div class="ic"><a class="sor" href="#ara">${ik('ara')}<span>Sınıfta başka bir şey mi oldu?</span></a><a class="lnk" href="#durumlar">Şu an ne yapayım? Durumlara göz at</a></div></section>
    ${acik.length ? `<section class="kat"><div class="ic"><h2>Sınıfta deniyorsun</h2><ul class="dizi">${acik.map(d => satir('nasil-' + d.s, d.ne, `${Q[d.s].q} ${tarih(d.t)} seçtin.`)).join('')}</ul></div></section>` : ''}
    <section class="kat"><div class="ic"><h2>Unutmadan</h2>${tk ? `<p>${tk} kart seni bekliyor. ${tk > 12 ? 'On ikişer on ikişer gelir, bir tur üç dört dakika.' : 'Üç dört dakika sürer.'}</p>` : bos ? '<p>İlk konunu okuyunca kartları ertesi gün burada seni bekler.</p>' : `<p>Bugünlük tekrar bitti. ${sonrakiTekrar()}</p>`}${tk || ys ? `<div class="sira" style="margin-top:4px">${tk ? '<a class="d" href="#tekrar">Tekrara başla</a>' : ''}${ys ? `<a class="d" href="#yeniden">${ys} soruya yeniden bak</a>` : ''}</div>` : ''}</div></section>
    ${sira.length ? `<section class="kat"><div class="ic"><h2>Sırada bekleyen sorular</h2><ul class="dizi">${sira.map(x => soruSatir(Q[x])).join('')}</ul></div></section>` : ''}${uyari()}`
  };
};
const acAlan = a => { const qs = gorunen().filter(q => q.a === a.id), ac1 = S.acik === a.id; if (!qs.length) return ''; return `<li><button aria-expanded="${ac1}" data-alan="${a.id}"><h2>${e(a.t)}</h2><small>${e(a.s)}</small>${ik('ileri')}</button><div class="ici" ${ac1 ? '' : 'hidden'}><ul class="dizi">${qs.map(soruSatir).join('')}</ul></div></li>`; };
E.sorular = () => ({
  yer: 'sorular', html: `<section class="alan"><div class="ic">${ust('', 'Sorular')}<h1>Aradığın şey bir ders adı değil, bir soru</h1><p class="can">${gorunen().length} soru, ${A.areas.length} alan. Her alanda sorular temelden ileriye dizili.</p><a class="sor" style="margin-top:20px" href="#ara">${ik('ara')}<span>Sınıfında olanı yaz</span></a></div></section>
  <section class="kat" style="padding-top:8px"><div class="ic"><ul class="alanlar">${A.areas.map(acAlan).join('')}</ul></div></section>
  <section class="kat"><div class="ic"><h2>Elinin altında</h2><p class="soluk">Bir soruya bağlı kalmadan açabileceğin araçlar.</p><div class="arac">
  ${[['durumlar', 'Şu an ne yapayım', `${A.say.o} durum, ilk adım ve plan`], ['sec', 'Yöntem seç', 'Üç cevapla sana uygun yöntem'], ['yontemler', 'Yöntemler', '24 yöntem, uygulama basamakları'], ['vakalar', 'Vakalar', '20 olay, karar senin'], ['atolyeler', 'Atölyeler', 'Amaç, kayıt ve grafik çalış'], ['listeler', 'Kontrol listeleri', 'Ders, toplantı ve görüşme öncesi'], ['ilk30', 'İlk otuz gün', 'Yeni sınıfta gün gün'], ['terimler', 'Terimler', 'Anlamı ve geçtiği konu'], ['braille', 'Braille yazıcı', 'Yaz, hücreleri gör'], ['dersler', 'Ders adıyla bul', '53 dersin yeni yeri']].map(([u, b, k]) => `<a href="#${u}"><b>${b}</b><span>${k}</span></a>`).join('')}</div></div></section>`
});
const soruUst = (q, k) => { const u = durum(q), n = q.t.length; return `<section class="alan"><div class="ic">${ust()}<h1 class="orta">${e(q.q)}</h1><p class="can">${{ a: `Anla aşaması. ${n > 1 ? `${n} konu var, ${u.okunan ? u.okunan + ' tanesini okudun' : 'henüz okumadın'}` : u.okunan ? 'Tek konusunu okudun' : 'Tek konu var'}.`, y: 'Yöntem aşaması. Ne yapacağını seç.', c: 'Çalış aşaması. Sınıftan önce burada dene.', d: 'Dene, son aşama. Küçük bir adım seç.' }[k]}</p></div></section>`; };
const sonra = (q, u) => { if (bu().yan) return donDugme(); const s = siradaki(q); return s.u === u ? '' : adimDugme(s); };
E.s1 = async id => {
  const q = Q[id], d = await yukle(id), t0 = d.t[q.l], bu = S.aktif === id;
  return {
    say: q.t.length > 1 ? `${durum(q).okunan}/${q.t.length}` : '', html: `${soruUst(q, 'a')}<section class="kat"><div class="ic"><h2>Kısa cevap</h2><p class="buyuk">${e(t0.essence)}</p><p>${e(t0.summary)}</p>
    ${bu ? '<p class="soluk kucuk">Bu, haftanın sorusu.</p>' : `<div class="sira"><button class="d" data-aktif="${id}">Bu haftanın sorusu yap</button>${S.sira.includes(id) ? '' : `<button class="d" data-sira="${id}">Sıraya al</button>`}</div>`}</div></section>
    ${durumBag(id)}<section class="kat"><div class="ic"><h2>Derinine in</h2><p class="soluk">${q.t.length > 1 ? 'Bu sırayla okursan her konu bir sonrakini açar.' : 'Bu sorunun tek ama uzun bir konusu var.'}</p><ul class="dizi">${q.t.map(t => { const m = A.topics[t]; return satir('k-' + t, m.t, `${m.g}. ${m.d} dakika`, durumIm(okundu(t))); }).join('')}</ul></div></section>
    <section class="serit"><div class="ic"><h2>Buradan nereye varırsın</h2><p class="buyuk">${e(q.can)}</p></div></section>
    <section class="kat"><div class="ic"><h2>Yakınındaki sorular</h2><ul class="dizi">${q.n.filter(n => !gizliMi(n)).map(n => soruSatir(Q[n])).join('')}</ul><button class="lnk soluk" data-gizle="${id}">Bu soru bana gerekmiyor, gizle</button></div></section>`, alt: sonra(q)
  };
};
E.s2 = id => {
  const q = Q[id];
  return {
    html: `${soruUst(q, 'y')}<section class="kat"><div class="ic">${q.m.length ? `<h2>${q.m.length > 1 ? 'Bu soruda işe yarayan yöntemler' : 'Bu soruda işe yarayan yöntem'}</h2><ul class="dizi">${q.m.map(m => `<li><a class="s" href="#y-${m}"><span><b>${e(A.M[m].name)}</b><small>${e(A.M[m].sum)}</small></span>${ik('ileri')}</a></li>`).join('')}</ul><p style="margin-top:16px">Kararsızsan üç kısa cevap ver, öğrencine uygun olanı göstereyim.</p><a class="d" href="#sec">Yöntem seç</a>` : ''}
    ${q.c.length ? `<h2 style="margin-top:${q.m.length ? 34 : 0}px">Hazırlık listesi</h2><ul class="dizi">${q.c.map(c => `<li><a class="s" href="#l-${c}"><span><b>${e(A.L[c].title)}</b><small>${A.L[c].items.length} madde</small></span>${ik('ileri')}</a></li>`).join('')}</ul>` : ''}</div></section>`, alt: sonra(q, 's2-' + id)
  };
};
E.s3 = id => {
  const q = Q[id], n = q.t.reduce((a, t) => a + A.topics[t].n, 0), u = durum(q);
  return {
    html: `${soruUst(q, 'c')}<section class="kat"><div class="ic">
    ${q.v.length ? `<h2>Karar ver</h2><p class="soluk">Bir olayın içine gir. Her kararın sonucu farklı.</p><ul class="dizi">${q.v.map(v => satir('v-' + v, A.V[v].title, A.V[v].student, durumIm(K.vaka.has(v)))).join('')}</ul>` : ''}
    ${q.w.length ? `<h2 style="margin-top:32px">Elini alıştır</h2><ul class="dizi">${q.w.map(w => satir('a-' + w, A.work[w].title, `${A.work[w].items.length} alıştırma`)).join('')}</ul>` : ''}
    <h2 style="margin-top:${q.v.length || q.w.length ? 32 : 0}px">Kendini yokla</h2><p class="soluk">Bu sorunun ${n} test sorusu var, sekizer sekizer gelir. ${u.dogru ? `Şimdiye kadar ${u.dogru} tanesini doğru yaptın.` : ''}</p><a class="d" href="#p-${id}">Sekiz soruyla başla</a>
    ${q.t.length > 1 ? `<h3 style="margin-top:28px">Yalnız bir konudan</h3><ul class="dizi">${q.t.map(t => satir('pk-' + t, A.topics[t].t, `${A.topics[t].n} soru`)).join('')}</ul>` : ''}</div></section>`, alt: sonra(q, 'p-' + id)
  };
};
E.s4 = id => {
  const q = Q[id], acik = S.deneme.find(d => d.s === id && !d.sonuc), dn = denemeler().filter(d => d.s === id && d.sonuc);
  const ad = q.t.slice().sort((a, b) => okundu(b) - okundu(a)).flatMap(t => A.topics[t].to.map(x => [t, x]));
  const li = ([t, x]) => `<li class="dene"><p>${e(x)}</p><p class="soluk kucuk">${e(A.topics[t].t)}</p><div><button class="lnk" data-dene="${id}" data-ne="${e(x)}">Bu hafta bunu dene</button></div></li>`;
  return {
    html: `${soruUst(q, 'd')}<section class="kat"><div class="ic">${acik ? `<h2>Bu hafta denediğin adım</h2><p class="buyuk">${e(acik.ne)}</p><p class="soluk">${tarih(acik.t)} seçtin.</p><div class="sira"><button class="d" data-vazgec="${acik.id}">Bu adımı bırak</button></div>` : `<h2>Bu hafta tek bir adım seç</h2><p class="soluk">Küçük olsun, yarın yapılabilsin. Sonra dönüp ne olduğunu yazarsın.</p><ul class="dizi">${ad.slice(0, 3).map(li).join('')}</ul>${ad.length > 3 ? `<details><summary class="lnk">Öteki ${ad.length - 3} adımı göster</summary><ul class="dizi">${ad.slice(3).map(li).join('')}</ul></details>` : ''}
    <label class="et" for="kendi">Ya da kendi adımını yaz</label><textarea id="kendi" rows="2" data-taslak="kendi-${id}">${e(S.taslak['kendi-' + id])}</textarea><div class="sira"><button class="d" data-kendi="${id}">Bunu deneyeceğim</button></div>`}</div></section>
    ${dn.length ? `<section class="kat"><div class="ic"><h2>Daha önce denediklerin</h2>${dn.map(kayitH).join('')}</div></section>` : ''}`, alt: acik ? adimDugme(siradaki(q)) : ''
  };
};
const SON = { iyi: 'İşe yaradı', kismen: 'Kısmen işe yaradı', yok: 'İşe yaramadı' };
const kayitH = d => `<div class="kayit"><p style="margin:0"><span class="sonuc ${d.sonuc}">${SON[d.sonuc]}</span> <span class="soluk kucuk">${tarih(d.t)}</span></p><p><b>${e(d.ne)}</b></p>${d.not ? `<p>${e(d.not)}</p>` : ''}</div>`;
E.nasil = id => {
  const q = Q[id], d = S.deneme.find(x => x.s === id && !x.sonuc);
  if (!d) return E.s4(id);
  return {
    html: `<section class="alan"><div class="ic">${ust('s4-' + id, q.q)}<h1 class="orta">Nasıl gitti?</h1><p class="can">${e(d.ne)}</p></div></section><section class="kat"><div class="ic"><div class="uc" role="group" aria-label="Sonuç">${Object.entries(SON).map(([k, v]) => `<button data-son="${k}" aria-pressed="${S.taslak['son-' + id] === k}">${v}</button>`).join('')}</div>
    <label class="et" for="ne">Ne oldu?</label><textarea id="ne" rows="4" data-taslak="ne-${id}" placeholder="Kısa bir cümle yeter">${e(S.taslak['ne-' + id])}</textarea><p class="soluk kucuk" style="margin-top:8px">Öğrencinden takma adla söz et; gerçek ad ve sağlık bilgisi yazma.</p>
    <button class="d koyu tam" data-bitir="${id}" style="margin-top:10px">Defterime yaz</button></div></section>`
  };
};
E.sonra = id => {
  const q = Q[id], d = denemeler().find(x => x.s === id && x.sonuc); if (!d) return E.s4(id);
  const u = durum(q), iyi = d.sonuc === 'iyi', m = q.m.map(x => A.M[x]).find(x => x.pit);
  return {
    html: `<section class="alan"><div class="ic">${ust('s4-' + id, q.q)}<h1 class="orta">${u.yer ? 'Bu artık senin' : iyi ? 'Bir kez işe yaradı' : 'Bu da bir veri'}</h1><p class="can">${u.yer ? e(q.can) : iyi ? 'Şimdi başka bir derste ya da başka bir öğrenciyle dene. İkinci kez de işe yararsa yerleşmiş sayılır.' : 'Öğrencinin verisine baktığın gibi bak: neyi değiştirirsen sonuç değişir?'}</p></div></section>
    <section class="kat"><div class="ic">${!iyi && m ? `<h2>Önce şunlara bak</h2><p class="soluk">${e(m.name)} uygularken sık düşülen hatalar.</p><ul>${m.pit.map(p => `<li style="margin-bottom:.5em">${e(p)}</li>`).join('')}</ul>` : ''}
    <h2 style="margin-top:${!iyi && m ? 28 : 0}px">${iyi ? 'Buradan sonra' : 'Belki asıl soru şu'}</h2><ul class="dizi">${iyi ? satir('s4-' + id, 'Bir adım daha seç', 'Aynı soru, başka bir an') : ''}${q.n.map(n => soruSatir(Q[n])).join('')}</ul></div></section>
    <section class="kat"><div class="ic"><h2>Defterine yazılan</h2>${kayitH(d)}<a class="lnk" href="#defter">Defterimi aç</a></div></section>`
  };
};

/* Derin okuma */
const TUR = { ornek: 'Çözümlü örnek', hata: 'Sık yapılan hatalar', adim: 'Adım adım', karar: 'Karar noktası', arastirma: 'Araştırma ne diyor' };
const KANIT = { 'güçlü': 'Kanıtı güçlü: çok sayıda iyi çalışmayla destekleniyor.', 'sınırlı': 'Kanıtı sınırlı: çalışma az ya da sonuçlar karışık. Kullanırken veriyle izle.', 'yok': 'Kanıtı yok: etkisi gösterilmemiş ya da zararlı olabilir.' };
function gorsel(v) {
  if (!v?.rows?.length) return '';
  if (v.type === 'table') return `<table class="yig"><caption>${e(v.title)}</caption><thead><tr>${v.rows[0].map(c => `<th scope="col">${e(c)}</th>`).join('')}</tr></thead><tbody>${v.rows.slice(1).map(r => `<tr>${r.map((c, i) => `<td data-b="${e(v.rows[0][i])}">${e(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return `<div class="blok adim"><p><b>${e(v.title)}</b></p><ol>${v.rows.map(r => { const c = r.filter(x => x !== '' && !/^\d+$/.test(x)); return `<li>${c.length > 1 ? `<b>${e(c[0])}</b><br>${e(c.slice(1).join(', '))}` : e(c[0])}</li>`; }).join('')}</ol></div>`;
}
E.k = async tid => {
  const m = A.topics[tid], q = Q[m.h], son = konudanSonra(tid), yan = bu().yan, d = await yukle(q.id), t = d.t[tid], i = q.t.indexOf(tid);
  const bol = [['oz', 'Özü'], ...t.body.map((b, j) => ['b' + j, b.h]), ['sinif', 'Sınıftan bir an'], ['karsi', 'Doğrusu ve yanlışı'], t.confused.length && ['karisan', 'Karıştırılanlar'], t.visual && ['tablo', t.visual.title || 'Tek bakışta'], ['derin', 'Daha derine'], ['yarin', 'Yarın sınıfta'], ['kaynak', 'Kaynaklar']].filter(Boolean);
  E.k.bol = bol; E.k.t = t; const im = {}; t.vy.forEach((y, j) => { if (y) ((im[y[0]] ??= {})[y[1]] ??= []).push(j); }); const acikta = t.verify.filter((_, j) => !t.vy[j]), ms = topicMastery(tid).score;
  return {
    dk: m.d, say: q.t.length > 1 ? `${i + 1}/${q.t.length}` : '', html: `<section class="alan"><div class="ic">${ust('s1-' + q.id, q.q)}<h1 class="orta">${e(t.title)}</h1><p class="can">${bu().q !== q.id ? `“${e(q.q)}” sorusundan. ` : yan ? '' : q.t.length > 1 ? `Anla aşaması, ${q.t.length} konudan ${i + 1}. ` : 'Anla aşaması, tek konu. '}${m.d} dakika. Bitince: ${e(t.goal.charAt(0).toLocaleLowerCase('tr') + t.goal.slice(1).replace(/[.\s]+$/, ''))}.</p>
    <div class="sira" style="margin-top:12px;gap:0 22px"><button class="lnk" data-bolumler>Bu sayfada</button>${sesVar() ? '<button class="lnk" data-dinle>Dinle</button>' : ''}<button class="lnk" data-pdf>PDF</button><button class="lnk" data-yazi>Yazı</button></div></div></section>
    <article class="kat oku"><h2 class="gor">Anlatım</h2><p class="oz" id="b-oz">${e(t.essence)}</p><p>${e(t.summary)}</p>
    ${t.body.map((b, j) => `<section id="b-b${j}" class="blok ${b.k === 'karar' ? '' : b.k || ''}">${TUR[b.k] && !kat(b.h).includes(kat(TUR[b.k]).split(' ').at(-1).slice(0, 5)) ? `<span class="tur">${TUR[b.k]}</span>` : ''}<h3>${e(b.h)}</h3>${metin(b.t, im['b' + j])}</section>`).join('')}
    <section class="sinif" id="b-sinif"><h2>Sınıftan bir an</h2><p>${e(t.classroom)}</p></section>
    <section id="b-karsi"><h2>Doğrusu ve yanlışı</h2>${t.examples.map(x => `<div class="cift"><div class="karsi"><p class="e"><b>${ik('tik')}Böyle</b>${e(x.good)}</p><p class="h"><b>${ik('carpi')}Böyle değil</b>${e(x.bad)}</p></div><p class="soluk">${e(x.why)}</p></div>`).join('')}</section>
    ${t.confused.length ? `<section id="b-karisan"><h2>Karıştırılanlar</h2>${t.confused.map(x => `<div class="cift"><b>${e(x.a)} ile ${e(x.b)}</b><p>${e(x.diff)}</p></div>`).join('')}</section>` : ''}
    ${t.visual ? `<section id="b-tablo" style="margin-top:2.2em">${gorsel(t.visual)}</section>` : ''}
    <section id="b-derin"><h2>Daha derine</h2>${metin(t.deep, im.d)}${KANIT[t.evidence] ? `<p><b>${KANIT[t.evidence]}</b></p>` : ''}</section>
    <section id="b-yarin"><h2>Yarın sınıfta</h2><ul class="dizi" style="padding:0">${t.tomorrow.map(x => `<li class="dene" style="margin:0"><p>${e(x)}</p><div><button class="lnk" data-dene="${q.id}" data-ne="${e(x)}">Bu hafta bunu dene</button></div></li>`).join('')}</ul></section>
    <section><h2>Bu konunun terimleri</h2><p class="soluk kucuk">Dokun, anlamını ve başka nerede geçtiğini gör.</p><div class="terim">${t.concepts.map(c => `<button data-terim="${e(c)}">${e(c)}</button>`).join('')}</div></section>
    <section><h2>Buradan açılan kapılar</h2><ul class="dizi" style="padding:0">${baglar(tid).join('')}</ul></section>
    <section><label class="et" for="kn" style="font-size:1.42em;font-family:var(--bas);font-weight:var(--bas-k)">Kendine not</label><textarea id="kn" rows="3" data-not="${tid}" placeholder="Bu konudan aklında ne kalsın?">${e(ctx.notes['not:' + tid]?.text)}</textarea><p class="soluk kucuk" style="margin-top:8px">Öğrencinden takma adla söz et; gerçek ad ve sağlık bilgisi yazma.</p></section>
    <section id="b-kaynak"><h2>Kaynaklar</h2><ul class="kucuk">${t.sources.filter(Boolean).map(s => `<li>${e(s)}</li>`).join('')}</ul>${t.legal ? `<p class="kucuk"><b>Dayandığı metinler:</b> ${e((t.legal.laws || []).join('; '))}. ${t.legal.checked ? `Resmî metinle ${e(t.legal.checked.date)} tarihinde karşılaştırıldı.` : ''} Resmî işte kullanmadan önce güncel hâline bak.</p>` : ''}${acikta.length ? `<details><summary class="lnk">Doğrulanacak ${acikta.length} ayrıntı daha var</summary><ul class="kucuk">${acikta.map(s => `<li>${e(s)}</li>`).join('')}</ul></details>` : ''}<button class="lnk" data-hata="${tid}">Bu konuda bir hata var</button></section></article>`,
    alt: yan ? donDugme() : `<div class="altadim"><button data-okudum="${tid}"><span><small id="kalan" data-ek="${e(son.k)}">${e(son.k)}</small>${okundu(tid) ? '' : 'Okudum. '}${/^k-/.test(son.u) ? 'Sırada: ' + e(son.b) : e(son.b)}</span>${ik('ileri')}</button></div>`
  };
};
function baglar(tid) {
  const h = A.topics[tid].h, o = [];
  for (const m of A.methods) if (m.t.includes(tid)) o.push(satir('y-' + m.id, m.name, 'Yöntem'));
  for (const v of A.cases) if (v.topics.includes(tid)) o.push(satir('v-' + v.id, v.title, 'Vaka'));
  for (const [i, w] of Object.entries(A.work)) if (w.topics.includes(tid)) o.push(satir('a-' + i, w.title, 'Atölye'));
  o.push(satir('pk-' + tid, 'Bu konuyu yokla', `${A.topics[tid].n} soru`));
  for (const n of Q[h].n.slice(0, 2)) o.push(satir('s1-' + n, Q[n].q, 'Yakındaki soru'));
  return o;
}
E.y = id => {
  const m = A.M[id], q = Q[bu().yan ? ogeSoru('y-' + id, bu().q) : bu().q], sr = q.m.indexOf(id); S.yontem[q.id] = 1; kaydet();
  const diger = A.qs.filter(x => x.m.includes(id) && x.id !== q.id);
  return {
    say: q.m.length > 1 ? `${sr + 1}/${q.m.length}` : '', html: `<section class="alan"><div class="ic">${ust()}<h1 class="orta">${e(m.name)}</h1><p class="can">${bu().yan ? '' : `Yöntem aşaması${q.m.length > 1 ? `, ${q.m.length} yöntemden ${sr + 1}.` : '.'} `}${e(m.when || m.sum)}</p></div></section><article class="kat oku">${m.when ? `<p>${e(m.sum)}</p>` : ''}<p><b>${KANIT[m.ev]}</b></p>
    ${m.steps ? `<section class="blok adim"><h2>Nasıl uygulanır</h2><ol>${m.steps.map(s => `<li>${e(s)}</li>`).join('')}</ol></section><section class="blok karar"><h3>Neyi kaydedersin</h3><p>${e(m.data)}</p></section><section><h2>Sık düşülen hatalar</h2><ul>${m.pit.map(s => `<li>${e(s)}</li>`).join('')}</ul></section>` : `<p>Bu yöntemin uygulama basamakları aşağıdaki konunun içinde anlatılıyor.</p>`}
    <section><h2>Neden işe yaradığını oku</h2><ul class="dizi" style="padding:0">${m.t.map(t => satir('k-' + t, A.topics[t].t, Q[A.topics[t].h].q, durumIm(okundu(t)))).join('')}</ul></section>
    ${diger.length ? `<section><h2>Bu yöntemin yanıtladığı öteki sorular</h2><ul class="dizi" style="padding:0">${diger.map(soruSatir).join('')}</ul></section>` : ''}</article>`, alt: sonra(q)
  };
};
const bagSoru = f => (f(Q[bu().q]) ? Q[bu().q] : A.qs.find(f));

/* Vaka */
E.v = id => {
  const v = A.V[id], q = bagSoru(x => x.v.includes(id));
  if (!E.v.d || E.v.d.id !== id) E.v.d = { id, n: v.start, yol: [] };
  const g = E.v.d, n = v.nodes[g.n], son = g.yol.at(-1), bekle = g.bekle;
  const gec = `<div class="gecmis">${g.yol.map(([t, c]) => `<p class="soluk kucuk">${e(c.t)}</p>`).join('')}</div>`;
  let ic;
  if (n.end && !bekle) {
    ic = `<div class="olay"><p class="yonu ${n.rating}">${{ iyi: 'İyi bir yol çizdin', kabul: 'İşe yarar ama eksik', 'zayıf': 'Sorun sürüyor' }[n.rating]}</p><p>${e(n.text)}</p></div><h2 style="margin-top:28px">Cebine koy</h2><ul>${v.takeaways.map(x => `<li style="margin-bottom:.6em">${e(x)}</li>`).join('')}</ul><div class="sira"><button class="d" data-vbas>Başka bir yol dene</button></div>
    <h2 style="margin-top:32px">Bu kararların arkasındaki konular</h2><ul class="dizi">${v.topics.map(t => satir('k-' + t, A.topics[t].t, '', durumIm(okundu(t)))).join('')}</ul>`;
    if (!K.vaka.has(id)) { K.vaka.add(id); kvYaz('caseDone', r => ({ ids: [...new Set([...r.ids, id])] }), { ids: [] }); }
  } else if (bekle) ic = `<p class="soluk">Kararın</p><p class="olay"><b>${e(son[1].t)}</b></p><p class="olay">${e(son[1].outcome)}</p><section class="blok karar"><p class="yonu ${son[1].q}">${{ iyi: 'Güçlü karar', kabul: 'Kabul edilebilir karar', 'zayıf': 'Zayıf karar' }[son[1].q]}</p><p>${e(son[1].why)}</p></section>`;
  else ic = `${g.yol.length ? '' : `<p class="soluk">${e(v.student)}</p>`}<p class="olay">${e(n.text)}</p><h2 style="font-size:1.25rem;margin:24px 0 12px">Ne yaparsın?</h2><ul class="sec">${n.choices.map((c, i) => `<li><button data-karar="${i}"><span>${e(c.t)}</span></button></li>`).join('')}</ul>`;
  return { html: `<section class="alan"><div class="ic">${ust('s3-' + q.id, q.q)}<h1 class="orta">${e(v.title)}</h1><div class="olcu" style="margin-top:18px"><i style="width:${n.end && !bekle ? 100 : Math.min(90, g.yol.length * 25 + 8)}%"></i></div></div></section><section class="kat"><div class="ic">${ic}</div></section>`, alt: bekle ? `<div class="altadim"><button data-devamv><span>Sonra ne oldu?</span>${ik('ileri')}</button></div>` : n.end ? sonra(q) : '' };
};

/* Atölyeler */
function grafikSvg(g) {
  const W = 340, H = 200, sol = 34, alt1 = 26, hep = g.series.flatMap(s => s.phases.flatMap(p => p.data)), mx = Math.max(100 * (Math.max(...hep) > 20), ...hep) || 1;
  return g.series.map(s => {
    const N = s.phases.reduce((a, p) => a + p.data.length, 0), X = i => sol + (i + .5) * (W - sol - 6) / N, Y = v => 22 + (1 - v / mx) * (H - 22 - alt1); let i = 0, o = '';
    [0, .5, 1].forEach(k => o += `<path d="M${sol} ${Y(mx * k)}H${W - 6}" stroke="var(--cizgi)"/><text x="${sol - 6}" y="${Y(mx * k) + 4}" text-anchor="end">${Math.round(mx * k)}</text>`);
    s.phases.forEach((p, k) => { const b = i; if (k) o += `<path d="M${(X(i) + X(i - 1)) / 2} 14V${H - alt1}" stroke="var(--soluk)" stroke-dasharray="4 4"/>`; o += `<polyline points="${p.data.map(v => `${X(i++)},${Y(v)}`).join(' ')}" fill="none" stroke="var(--bag)" stroke-width="2"/>`; p.data.forEach((v, j) => o += `<circle cx="${X(b + j)}" cy="${Y(v)}" r="4" fill="var(--bag)"/>`); o += `<text x="${(X(b) + X(i - 1)) / 2}" y="13" text-anchor="middle">${e(p.label)}</text>`; });
    return `<svg class="grafik" viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(s.name + ', ' + g.yLabel + ': ' + s.phases.map(p => p.label + ' evresi ' + p.data.join(', ')).join('; '))}">${o}<text x="${W / 2}" y="${H - 4}" text-anchor="middle">${e(s.name)}, oturumlar</text></svg>`;
  }).join('');
}
E.a = id => {
  const w = A.work[id], q = bagSoru(x => x.w.includes(id)), k = (S.atolye[id] || 0) % w.items.length, x = w.items[k], g = E.a.g?.k === id + k ? E.a.g : (E.a.g = { k: id + k });
  const opt = x.options || (w.types && Object.keys(w.types)), dogru = w.types ? opt.indexOf(x.a) : x.a;
  const gor = x.options || w.types ? null : { target: ['“' + x.vague + '”', x.context, 'Bu cümleyi sayılabilir bir tanıma çevir', x.model, x.why], goals: ['Performans düzeyi', x.level, 'Bir uzun dönemli, birkaç kısa dönemli amaç yaz', [x.model_uda, ...(x.model_kda || [])].map(e).join('</p><p>'), x.note], taskAnalysis: [x.skill, 'Beceriyi, tek tek gözleyebileceğin basamaklara ayır.', 'Basamakları yaz', (x.steps || []).map((s, i) => `${i + 1}. ${e(s)}`).join('<br>'), x.note] }[id];
  const ic = gor ? `<h2>${e(gor[0])}</h2><p>${e(gor[1])}</p><label class="et" for="at">${gor[2]}</label><textarea id="at" rows="5" data-taslak="at-${id}-${k}">${e(S.taslak[`at-${id}-${k}`])}</textarea>${g.ac ? `<section class="blok karar"><span class="tur">Örnek yanıt</span><p>${id === 'target' ? e(gor[3]) : gor[3]}</p></section><p style="margin-top:16px">${e(gor[4])}</p>` : `<div class="sira"><button class="d koyu" data-atac>Örnekle karşılaştır</button></div>`}`
    : `${x.rows ? `<h2>${e(x.student)}</h2>${x.rows.map(r => `<div class="cift"><p><b>Önce</b> ${e(r.a)}</p><p><b>Davranış</b> ${e(r.b)}</p><p><b>Sonra</b> ${e(r.c)}</p></div>`).join('')}<p class="kok" style="margin-top:14px">Bu davranış öğrenciye ne kazandırıyor?</p>` : ''}${x.series ? `<h2>${e(x.title)}</h2><p class="soluk kucuk">${e(x.yLabel)}</p>${grafikSvg(x)}<p class="kok">${e(x.question)}</p>` : ''}${x.scenario ? `<p class="kok">${e(x.scenario)}</p>` : ''}
    <ul class="sec${g.s != null ? ' bitti' : ''}">${opt.map((o, i) => `<li><button data-ats="${i}" ${g.s != null ? 'disabled' : ''} class="${g.s == null ? '' : i === dogru ? 'd1' : i === g.s ? 'y1' : ''}"><span class="im">${g.s == null ? '' : ik(i === dogru ? 'tik' : 'carpi')}</span><span>${g.s != null && i === dogru ? '<small>Doğru cevap</small>' : g.s === i ? '<small>Senin cevabın</small>' : ''}${e(o.charAt(0).toLocaleUpperCase('tr') + o.slice(1))}</span></button></li>`).join('')}</ul>${g.s != null ? `<section class="blok karar" style="margin-top:18px"><p>${e(x.why)}</p>${x.next ? `<p><b>Sonra ne yapılır?</b> ${e(x.next)}</p>` : ''}</section>` : ''}`;
  return { html: `<section class="alan"><div class="ic">${ust('s3-' + q.id, q.q)}<h1 class="orta">${e(w.title)}</h1><p class="can">${k + 1}. alıştırma, toplam ${w.items.length}</p></div></section><section class="kat"><div class="ic">${k === 0 && !g.ac && g.s == null ? `<p class="soluk">${e(w.intro)}</p>` : ''}${ic}
    ${w.checklist && gor ? `<details style="margin-top:14px"><summary class="lnk">Kendi yazdığını denetle</summary><ul>${w.checklist.map(c => `<li style="margin-bottom:.5em">${e(c)}</li>`).join('')}</ul></details>` : ''}</div></section>`, alt: `<div class="altadim"><button data-atson="${id}"><span>Sonraki alıştırma</span>${ik('ileri')}</button></div>` };
};

/* Yoklama: tek soru, tek ekran; cevaptan sonra yalnız doğru ve senin yanlışın öne çıkar */
let P = null;
const karis = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
async function yokla(q, tid, anahtar) {
  const d = await yukle(q.id), hep = (tid ? [tid] : q.t).flatMap(t => d.q[t]);
  const son = cevaplar().m, yeni = hep.filter(x => !son.get(x.id)), oncelik = tid ? yeni : [...yeni.filter(x => okundu(x.topic)), ...karis(yeni.filter(x => !okundu(x.topic)))];
  const s = (oncelik.length >= 8 ? oncelik : [...oncelik, ...karis(hep.filter(x => son.get(x.id)))]).slice(0, 8);
  P = { anahtar, q, s: s.sort((a, b) => a.diff - b.diff), i: 0, d: [], c: null, t0: Date.now() };
}
E.p = async id => { if (P?.anahtar !== 'p-' + id) await yokla(Q[id], null, 'p-' + id); return soruEkran(); };
E.pk = async tid => { if (P?.anahtar !== 'pk-' + tid) await yokla(Q[A.topics[tid].h], tid, 'pk-' + tid); return soruEkran(); };
E.yeniden = async () => { if (P?.anahtar !== 'yeniden') { const s = (await Promise.all(yenidenListe().slice(0, 8).map(getQuestion))).filter(Boolean); P = { anahtar: 'yeniden', q: null, s, i: 0, d: [], c: null, t0: Date.now() }; } if (!P.s.length) return { html: `<section class="alan"><div class="ic">${ust('bugun')}<h1>Yeniden sorulacak soru yok</h1><p class="can">Yanlış yaptıkların ya da emin olmadıkların zamanı gelince burada olur.</p></div></section><section class="kat"><div class="ic"><a class="d" href="#bugun">Bugün ekranına dön</a></div></section>` }; return soruEkran(); };
function soruEkran() {
  const { q, s, i } = P, geri = ust('bugun');
  if (i >= s.length) {
    const n = P.d.filter(x => x.d).length, zor = [...new Set(P.d.filter(x => !x.d).map(x => x.t))], emin = P.d.filter(x => !x.d && x.emin).length;
    return { html: `<section class="alan"><div class="ic">${geri}<h1>${s.length} sorudan ${n} doğru</h1><p class="can">${emin ? `${emin} soruda emindin ama yanıldın. Önce onların konusuna dönmek en çok işine yarar.` : n === s.length ? 'Hepsi yerinde. Artık sınıfta deneyebilirsin.' : 'Yanlış yaptıkların bir sonraki turda yeniden gelir.'}</p></div></section><section class="kat"><div class="ic">${zor.length ? `<h2>Yeniden bakılacak konular</h2><ul class="dizi">${zor.map(t => satir('k-' + t, A.topics[t].t, A.topics[t].e)).join('')}</ul>` : ''}<div class="sira">${q || yenidenListe().length ? `<button class="d" data-yeniden>${q ? 'Sekiz soru daha' : 'Sıradaki sorular'}</button>` : ''}${q ? '' : '<a class="d" href="#bugun">Bugün ekranına dön</a>'}</div></div></section>`, alt: q ? sonra(q) : '' };
  }
  const x = s[i], c = P.c; let ic = '', h = '';
  if (x.o) ic = `<ul class="sec${c ? ' bitti' : ''}">${x.o.map((o, j) => `<li><button data-sik="${j}" aria-pressed="${P.sik === j}" ${c ? 'disabled' : ''} class="${!c ? '' : j === x.a ? 'd1' : j === c.s ? 'y1' : ''}"><span class="im">${c ? ik(j === x.a ? 'tik' : 'carpi') : ''}</span><span>${c && j === x.a ? `<small>${c.s === j ? 'Senin cevabın, bildin' : x.t === 'tf' ? 'Olması gereken' : 'Doğru cevap'}</small>` : c && j === c.s ? '<small>Senin cevabın</small>' : ''}${e(o)}</span></button></li>`).join('')}</ul>`;
  if (x.order) { P.dz ??= karis(x.order); P.sr ??= []; const li = c ? x.order : P.dz; ic = `<p class="soluk">${c ? 'Doğru sıra' : 'Önce geleni önce dokun. Geri almak için yeniden dokun.'}</p><ul class="sirala">${li.map((o, j) => { const n = P.sr.indexOf(o); return `<li><button data-dz="${e(o)}" ${c ? 'disabled' : ''} class="${!c && n >= 0 ? 'sec1' : ''}"><span class="no">${c ? j + 1 : n >= 0 ? n + 1 : ''}</span><span>${e(o)}${c && n !== j ? `<br><span class="soluk kucuk">Sen ${n + 1}. sıraya koydun</span>` : ''}</span></button></li>`; }).join('')}</ul>`; }
  if (x.pairs) { P.sg ??= karis(x.pairs.map(p => p[1])); P.es ??= {}; ic = x.pairs.map(([a, b], j) => `<div class="esle"><b id="es${j}">${e(a)}</b>${c ? `<p style="margin:0">${e(b)}</p>${P.es[j] !== b ? `<p class="sonuc yok" style="margin:4px 0 0;font-size:.93rem">Sen “${e(P.es[j])}” dedin</p>` : ''}` : `<select data-es="${j}" aria-labelledby="es${j}"><option value="">Karşılığını seç</option>${P.sg.map(o => `<option ${P.es[j] === o ? 'selected' : ''}>${e(o)}</option>`).join('')}</select>`}</div>`).join(''); }
  const hazir = x.o ? P.sik != null : x.order ? P.sr.length === x.order.length : x.pairs.every((_, j) => P.es[j]);
  if (c) {
    const dg = x.o ? x.o[x.a] : null, nedenY = !c.d && x.w?.[c.s];
    h = `<section class="hukum${c.d ? '' : ' y'}" tabindex="-1" aria-label="Sonuç"><div><h2>${c.d ? 'Bildin' : c.emin ? 'Emindin, ama yanlış' : 'Bu değil'}</h2>${x.t === 'tf' ? `<p><b>Bu ifade ${x.a ? 'yanlış' : 'doğru'}.</b></p>` : !c.d && dg ? `<p><b>Doğru cevap: ${e(dg)}</b></p>` : ''}${nedenY ? `<p>${e(nedenY)}</p>` : ''}<p>${e(x.e)}</p><button class="d koyu" data-sonraki>Devam</button>${c.d ? '' : `<a class="lnk" href="#k-${x.topic}">Konuya bak: ${e(A.topics[x.topic].t)}</a>`}<button class="lnk kucuk" data-hata="${x.id}">Bu soruda hata var</button></div></section>`;
  }
  return { say: `${i + 1}/${s.length}`, sonuc: !!c, html: `<section class="alan" style="padding-bottom:16px"><div class="ic">${geri}<div class="olcu" role="img" aria-label="Soru ${i + 1}, toplam ${s.length}"><i style="width:${(i + (c ? 1 : 0)) / s.length * 100}%"></i></div></div></section><section class="kat"><div class="ic"><p class="soluk kucuk" style="margin-bottom:8px">${i + 1}. soru, ${s.length} soruluk tur</p><h1 class="kok" style="font-family:var(--met)">${e(x.stem)}</h1>${ic}</div></section>`, alt: h || `<div class="altsabit"><div class="uc" style="grid-template-columns:1fr 1fr"><button class="d" data-cevap="0" ${hazir ? '' : 'disabled'}>Emin değilim</button><button class="d koyu" data-cevap="1" ${hazir ? '' : 'disabled'}>Eminim</button></div></div>` };
}
function cevapla(emin) {
  const x = P.s[P.i], d = x.o ? P.sik === x.a : x.order ? x.order.every((o, j) => P.sr[j] === o) : x.pairs.every((p, j) => P.es[j] === p[1]);
  P.c = { d, emin, s: P.sik }; P.d.push({ d, emin, t: x.topic }); recordAttempt(x, { correct: d, answer: x.o ? P.sik : x.order ? P.sr : P.es }, emin ? 'sure' : 'unsure', Date.now() - P.t0, 'yokla'); ciz(true);
}

/* Tekrar: hatırlama hesabı (FSRS) aralığı belirler; bilinemeyen kart turun sonunda bir kez daha gelir */
let R = null;
const kartUzun = f => f.length > 90 || /\n/.test(f);
E.tekrar = async () => {
  if (!R) { const l = await Promise.all(todaysCards().today.slice(0, 12).map(async c => { const k = await getCard(c.id); return k && { ...k, t: ctx.cardIndex[c.id] }; })); R = { k: l.filter(Boolean), i: 0, ac: false, bil: 0, zor: new Set() }; }
  const n = R.k.length, k = R.k[R.i];
  if (!n) return { html: `<section class="alan"><div class="ic">${ust('bugun')}<h1>Şimdi tekrar edecek kart yok</h1><p class="can">${Object.keys(ctx.cards).length ? sonrakiTekrar() : 'Bir konuyu okuyunca kartları ertesi gün burada olur.'}</p></div></section><section class="kat"><div class="ic"><a class="d" href="#sorular">Bir soru seç</a></div></section>` };
  if (!k) { const kl = todaysCards().today.length; return { html: `<section class="alan"><div class="ic">${ust('bugun')}<h1>${kl ? 'Bu tur bitti' : 'Bugünlük bu kadar'}</h1><p class="can">${R.zor.size ? `${R.zor.size} kart seni zorladı; onlar daha erken gelecek.` : 'Hepsini hatırladın. Aralar açılıyor.'}</p></div></section><section class="kat"><div class="ic"><h2>Bu kartların geldiği sorular</h2><ul class="dizi">${[...new Set(R.k.map(c => A.topics[c.t].h))].map(q => soruSatir(Q[q])).join('')}</ul><div class="sira">${kl ? `<button class="d" data-yenitekrar>${Math.min(12, kl)} kart daha</button>` : ''}<a class="d" href="#bugun">Bugün ekranına dön</a></div></div></section>` }; }
  const on = R.ac ? preview(ctx.cards[k.id] || { id: k.id, state: 'new' }, Date.now(), opts()) : null;
  return { html: `<section class="alan" style="padding-bottom:16px"><div class="ic">${ust('bugun')}<div class="olcu" role="img" aria-label="Kart ${R.i + 1}, toplam ${n}"><i style="width:${R.i / n * 100}%"></i></div></div></section><section class="kat"><div class="ic kart1"><p class="soluk kucuk">${R.i + 1}. kart, ${n} kart. ${e(A.topics[k.t].t)}</p><div class="on${kartUzun(k.f) ? ' uzun' : ''}">${e(k.f)}</div>${R.ac ? `<div class="arka" tabindex="-1">${e(k.b)}</div><a class="lnk" href="#k-${k.t}">Konusunu aç</a>` : ''}</div></section>`, alt: `<div class="altsabit"><div>${R.ac ? `<div class="uc">${[[1, 'Bilemedim'], [2, 'Zorlandım'], [3, 'Bildim']].map(([g, a]) => `<button data-kart="${g}">${a}<small>${g === 1 ? 'birazdan' : fmtInterval(on[g], Date.now())}</small></button>`).join('')}</div>` : `<button class="d koyu tam" data-cevir>Cevabı gör</button>`}</div></div>` };
};

/* Defterim */
E.defter = () => {
  const dn0 = denemeler().filter(d => d.sonuc);
  const qs = A.qs.map(q => [q, durum(q)]), yap = qs.filter(([q, u]) => u.d && dn0.some(d => d.s === q.id && d.sonuc !== 'yok')).sort((a, b) => b[1].duzey - a[1].duzey), dn = denemeler().filter(d => d.sonuc), nt = Object.values(ctx.notes).filter(n => n.id.startsWith('not:') && A.topics[n.id.slice(4)]).sort((a, b) => b.at - a.at), h7 = Date.now() - 7 * GUN, hk = Object.values(ctx.topicState).filter(t => t.status === 'done' && t.doneAt > h7 && A.topics[t.id]).length, hs = ctx.attempts.filter(a => a.at > h7).length, hd = dn.filter(d => d.t > h7).length, tz = misTopics().slice(0, 3), zy = Object.keys(ctx.topicState).filter(t => okundu(t) && A.topics[t] && !tz.includes(t) && !gizliMi(A.topics[t].h)).map(t => [t, topicMastery(t).score]).filter(x => x[1] < 45).sort((a, b) => a[1] - b[1]).slice(0, 3 - tz.length);
  return {
    yer: 'defter', html: `<section class="alan"><div class="ic">${ust('', 'Defterim')}<h1>${yap.length ? 'Sınıfında yapabildiklerin' : 'Burada sınıfında denediklerin birikecek'}</h1>${yap.length ? `<ul class="yap" style="margin-top:16px">${yap.slice(0, 6).map(([q, u]) => `<li>${ik('tik')}<span>${e(q.can)}${u.yer ? ' <b>Yerleşti.</b>' : ''}</span></li>`).join('')}</ul>` : '<p class="can">Bir soruyu okuyup sınıfta bir adım dene, sonra ne olduğunu yaz. İlk cümlen buraya gelir.</p>'}</div></section>
    <section class="serit" style="margin-top:0"><div class="ic"><h2>Son yedi gün</h2><p>${hk + hs + hd ? [hk && `${hk} konu okudun`, hs && `${hs} soru yanıtladın`, hd && `${hd} adım denedin`].filter(Boolean).join(', ') + '.' : 'Henüz bir kayıt yok. Bir soru seçip ilk konuyu okuyarak başlayabilirsin.'}</p></div></section>
    ${tz.length + zy.length ? `<section class="kat"><div class="ic"><h2>Tazelemen iyi olur</h2><ul class="dizi">${tz.map(t => satir('k-' + t, A.topics[t].t, 'Eminken yanıldığın bir soru var')).join('')}${zy.map(([t]) => satir('k-' + t, A.topics[t].t, 'Okudun ama henüz pekişmedi')).join('')}</ul></div></section>` : ''}
    <section class="kat"><div class="ic"><h2>Alanların</h2><p class="soluk">Her nokta bir soru. Okudukça, alıştırdıkça ve denedikçe yükselir; en üstte yerleşmiş olanlar var.</p><ul class="gel">${A.areas.map(a => { const l = qs.filter(([q]) => q.a === a.id && !gizliMi(q.id)), n = l.length; if (!n) return ''; const x = i => (i + .5) * 100 / n, y = d => 98.5 - d * 24.6, b = l.filter(([, u]) => u.duzey).length; return `<li><a href="#sorular" data-ac="${a.id}"><span class="bs"><b>${e(a.t)}</b><span>${b ? `${n} sorudan ${b}` : `${n} soru bekliyor`}</span></span><span class="plan1" style="display:block" aria-hidden="true">${l.map(([, u], i) => `<i class="${u.duzey ? 'v' : ''}" style="left:${x(i)}%;top:${y(u.duzey)}%"></i>${u.duzey ? `<u style="left:${x(i)}%;top:${y(u.duzey)}%"></u>` : ''}`).join('')}</span></a></li>`; }).join('')}</ul></div></section>
    <section class="kat"><div class="ic"><h2>Denemelerin</h2>${dn.length ? dn.map(d => kayitH(d).replace('</div>', `<a class="lnk" href="#s4-${d.s}">${e(Q[d.s].q)}</a></div>`)).join('') : '<p class="soluk">Henüz deneme yok.</p>'}</div></section>
    ${nt.length ? `<section class="kat"><div class="ic"><h2>Notların</h2><ul class="dizi">${nt.map(n => satir('k-' + n.id.slice(4), n.text, A.topics[n.id.slice(4)].t)).join('')}</ul></div></section>` : ''}
    <section class="kat"><div class="ic"><h2>Kayıtların</h2><ul class="dizi">${satir('ayarlar', 'Ayarlar ve yedek', cloud.phase === 'tamam' ? 'Kayıtların hesabında da duruyor' : 'Yedek al, görünümü değiştir')}${dgSatir(`${A.say.dg} ayrıntı, resmî işte kullanmadan önce bak`)}${satir('hatalar', 'Bildirdiğin hatalar', '')}${satir('aranan', 'Bulamadığın aramalar', kacList().length ? kacList().length + ' arama' : '')}</ul></div></section>`
  };
};

/* Şu an ne yapayım: tek sayfada güvenlik, eleme, kayıt, neden ve öğretim */
let DUR = null; const durumYukle = () => DUR ??= fetch('veri/durum.json').then(r => { if (!r.ok) throw Error('durum'); return r.json(); }).then(d => { d.m = Object.fromEntries(d.o.map(x => [x.id, x])); return DUR.d = d; }).catch(h => { DUR = null; throw h; });
const durumBag = q => { const l = A.dl.filter(x => x[1] === q); return l.length ? `<section class="kat"><div class="ic"><h2>Şu an oluyorsa</h2><ul class="dizi">${l.map(x => satir('o-' + x[0], x[3])).join('')}</ul></div></section>` : ''; };
const bagSatir = b => { const [t, i] = parca(b); return { o: () => satir(b, A.D[i][3], 'Şu an ne yapayım'), k: () => satir(b, A.topics[i].t, 'Konu'), y: () => satir(b, A.M[i].name, 'Yöntem'), v: () => satir(b, A.V[i].title, 'Vaka'), l: () => satir(b, A.L[i].title, 'Kontrol listesi'), s1: () => satir(b, Q[i].q, 'Soru') }[t]?.() || ''; };
E.o = async id => {
  const D = await durumYukle(), o = D.m[id], q = Q[o.q], yan = bu().yan, k = o.k, ad = D.ad, li = l => l.map(x => `<li>${e(x)}</li>`).join('');
  const bol = E.k.bol = Object.keys(ad).filter(x => k[x]).map(x => [x, ad[x]]); E.k.t = { verify: k.dg || [] };
  const G = { simdi: l => `<ol>${li(l)}</ol>`, neden: l => l.map(([a, b, c]) => `<div class="cift"><b>${e(a)}</b><p class="soluk">${e(b)}</p><p>${e(c)}</p></div>`).join(''), ogret: l => `<ul class="dizi" style="padding:0">${l.map(x => `<li class="dene" style="margin:0"><p>${e(x)}</p><div><button class="lnk" data-dene="${q.id}" data-ne="${e(x)}">Bu hafta bunu dene</button></div></li>`).join('')}</ul>`, yapma: l => `<ul class="yapma">${l.map(x => `<li>${ik('carpi')}<span>${e(x)}</span></li>`).join('')}</ul>` };
  return { html: `<section class="alan"><div class="ic">${ust('s1-' + q.id, q.q)}<h1 class="orta">${e(o.b)}</h1><p class="can">${e(o.z)}</p><div class="sira" style="margin-top:12px;gap:0 22px"><button class="lnk" data-bolumler>Bu sayfada</button>${sesVar() ? '<button class="lnk" data-dinle>Dinle</button>' : ''}<button class="lnk" data-yazi>Yazı</button></div></div></section>
    <article class="kat oku durum1">${bol.map(([x, a]) => `<section id="b-${x}" class="d-${x}${x === 'simdi' ? ' blok adim' : ''}"><h2>${e(a)}</h2>${(G[x] || (l => `<ul>${li(l)}</ul>`))(k[x])}</section>`).join('')}
    ${k.bag ? `<section><h2>Derinine inmek için</h2><ul class="dizi" style="padding:0">${k.bag.map(bagSatir).join('')}</ul></section>` : ''}
    <section id="b-kaynak" data-sesyok><h2>Kaynaklar</h2>${k.kay ? `<ul class="kucuk">${k.kay.map(x => `<li><a href="${e(D.kay[x][1])}" target="_blank" rel="noopener noreferrer">${e(D.kay[x][0])}</a></li>`).join('')}</ul><p class="kucuk soluk">Yabancı kaynaklar Türkiye’deki okul düzenine uyarlandı. Okulunun planı ve hekimin sözü önce gelir.</p>` : '<p class="kucuk">Bu sayfa uygulamadaki konulardan derlendi; kaynakları o konuların sonunda.</p>'}<button class="lnk" data-hata="o-${id}">Bu sayfada bir hata var</button></section></article>`, alt: yan ? donDugme() : sonra(q) };
};
E.durumlar = () => arac('Şu an ne yapayım?', 'Sınıfta olanı bul; ilk adım, elenecekler ve plan tek sayfada.', `<a class="sor" href="#ara">${ik('ara')}<span>Kendi sözlerinle ara</span></a><div class="cip sar" role="group" aria-label="Bölüme git">${A.kat.map(([i, a]) => `<button data-kay="kt-${i}">${e(a)}</button>`).join('')}</div>${A.kat.map(([i, a]) => { const l = A.dl.filter(x => x[2] === i); return l.length ? `<h2 id="kt-${i}" tabindex="-1" style="margin-top:34px">${e(a)}</h2><ul class="dizi">${l.map(x => satir('o-' + x[0], x[3])).join('')}</ul>` : ''; }).join('')}`);

/* Arama: bütün metnin içine bakar, geçtiği yeri gösterir ve orada açar */
let ARA = '', ARATUR = '', motor = null, sonAra = null, araNo = 0, kacZ = 0;
const motorYukle = () => motor ??= Promise.all([fetch('veri/arama.json').then(r => { if (!r.ok) throw Error('arama'); return r.json(); }).then(kur), durumYukle()]).then(([f]) => motor.f = f).catch(h => { motor = null; throw h; });
const TUR1 = { o: 'Şu an ne yapayım', s1: 'Soru', k: 'Konu', y: 'Yöntem', v: 'Vaka', l: 'Kontrol listesi', a: 'Atölye' };
const TURLER = [['', 'Tümü'], ['o', 'Şimdi ne yap'], ['s1', 'Sorular'], ['k', 'Konular'], ['y', 'Yöntemler'], ['v', 'Vakalar']];
const kacList = () => { try { return JSON.parse(localStorage.getItem('oe-bulunamayan') || '[]'); } catch { return []; } };
function kacir(s) { s = s.trim().slice(0, 120); if (s.length < 4) return; try { const l = kacList().filter(x => katA(x.s) !== katA(s)); l.push({ s, t: Date.now() }); localStorage.setItem('oe-bulunamayan', JSON.stringify(l.slice(-100))); } catch { } }
const altBilgi = x => ({ o: () => A.D[x.id][4], s1: () => Q[x.id].can, k: () => A.topics[x.id].e, y: () => A.M[x.id].when || A.M[x.id].sum, v: () => A.V[x.id].student, l: () => '', a: () => A.work[x.id].intro })[x.t]();
function araSonuc() {
  if (!ARA.trim()) return `<h2>Son günlerde sınıfta</h2><ul class="dizi">${DURUMLAR.map(([i, t]) => satir('s1-' + i, t, Q[i].q)).join('')}</ul><a class="lnk" href="#durumlar">Durumlara göre göz at</a>`;
  if (!motor?.f) { motorYukle().then(() => araYaz(), () => { const k = $('#arasonuc'); if (k) k.innerHTML = '<h2>Arama açılamadı</h2><p>Bağlantını kontrol edip yeniden dene.</p><button class="d" data-tazele>Yeniden dene</button>'; }); return '<p class="soluk">Kütüphane açılıyor…</p>'; }
  const r = sonAra = motor.f(ARA, ARATUR); r.l = r.l.filter(x => !gizliMi(x.t === 's1' ? x.id : x.t === 'k' ? A.topics[x.id].h : x.t === 'o' ? A.D[x.id][1] : '')); r.no = ++araNo;
  const iyi = r.iyi && r.l.length, esik = iyi ? r.l[0].p * .42 : 0, l = r.l.filter(x => x.p > esik).slice(0, ARATUR ? 20 : 10); r.goster = l;
  clearTimeout(kacZ); if (!iyi && !ARATUR && sozler(ARA).length) { const s = ARA; kacZ = setTimeout(() => { if (ARA === s) kacir(s); }, 2500); }
  const cip = `<div class="cip" role="group" aria-label="Türe göre daralt">${TURLER.map(([k, a]) => `<button data-atur="${k}" aria-pressed="${k === ARATUR}">${a}</button>`).join('')}</div>`;
  if (!l.length) return cip + `<h2>${ARATUR ? 'Bu türde bir şey yok' : 'Bunu bulamadım'}</h2><p>${ARATUR ? 'Tümü’ne dönersen öteki türlere de bakarım.' : 'Davranışı ya da dersi başka bir sözle yazmayı dene. Aradığını bu cihazda not ettim; Defterim’de görebilirsin.'}</p><a class="d" href="#durumlar">Durumlara göre göz at</a>`;
  setTimeout(() => parcaYaz(r), 0);
  return cip + `<h2>${iyi ? 'En yakını' : 'Tam karşılığını bulamadım, en yakınları'}</h2><ul class="dizi sonuc1">${l.map((x, i) => `<li><a class="s" href="#${x.t}-${x.id}" data-as="${x.par?.[1] || ''}"><span><small class="tur2">${TUR1[x.t]}</small><b>${e(x.b)}</b><small class="pz" id="pz-${i}">${e(kirp(altBilgi(x), 130))}</small></span>${ik('ileri')}</a></li>${iyi && !i && l.length > 1 ? '</ul><h2 style="margin-top:26px">Bunlar da ilgili olabilir</h2><ul class="dizi sonuc1">' : ''}`).join('')}</ul><button class="lnk soluk" data-kacti>Aradığım bunların arasında yok</button>`;
}
const kirp = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, s.lastIndexOf(' ', n)) + '…' : s; };
let aZ = 0; const araYaz = () => { const k = $('#arasonuc'); if (k) k.innerHTML = araSonuc(); };
/* Geçtiği yer: eşleşen cümle, eşleşen sözler koyu */
function vurgula(metin1, r) {
  const ks = new Set(r.q.flatMap(t => [...t.m || []].filter(([, w]) => w > .54).map(([i]) => i))), say = t => { let n = 0; for (const x of sozler(t)) if (r.kok.has(x.k)) n++; return n; }; void ks;
  let en = null, p = 0; for (const c of String(metin1).split(/(?<=[.!?:;])\s+|\n+/)) { const n = say(c); if (n > p) { p = n; en = c; } } if (!en) return '';
  const soz1 = en.replace(/^[-\d.) ]+/, '').split(/(\s+)/); let ilk = soz1.findIndex(w => say(w)); const bas = Math.max(0, ilk - 16); return (bas ? '…' : '') + soz1.slice(bas, bas + 52).map(w => /\S/.test(w) && say(w) ? `<mark>${e(w)}</mark>` : e(w)).join('') + (soz1.length > bas + 52 ? '…' : '');
}
async function parcaYaz(r) {
  r.kok = motor.f.kokler(r.q);
  await Promise.all(r.goster.map(async (x, i) => {
    try {
      const c = x.par?.[1]; let m = '', h = x.par?.[2];
      if (x.t === 'k' && c) { const t = await loadTopic(x.id); m = c === 'oz' ? t.essence + ' ' + t.summary : c[0] === 'b' ? t.body[+c.slice(1)]?.t : { sinif: t.classroom, karsi: t.examples.map(y => y.good + '. ' + y.bad + '. ' + y.why).join(' '), karisan: t.confused.map(y => y.diff).join(' '), derin: t.deep, yarin: t.tomorrow.join(' ') }[c]; if (c === 'oz') h = ''; }
      else if (x.t === 'o' && c) { const o = DUR.d.m[x.id]; m = (o.k[c] || []).map(y => Array.isArray(y) ? y.join(' ') : y).join('\n'); }
      const el = $('#pz-' + i); if (r.no !== araNo || !el || !m) return; const v = vurgula(m, r); if (v) el.innerHTML = (h ? `<b>${e(h)}:</b> ` : '') + v;
    } catch { }
  }));
}
E.ara = () => { motorYukle().catch(() => { }); return { html: `<section class="alan"><div class="ic">${ust('bugun', '', 1)}<label for="arakutu"><h1 class="orta">Ne oldu, ne arıyorsun?</h1></label><input type="search" id="arakutu" style="margin-top:14px" value="${e(ARA)}" placeholder="Kendi sözlerinle yaz" autocomplete="off" enterkeyhint="search"></div></section><section class="kat"><div class="ic" id="arasonuc">${araSonuc()}</div></section>`, odak: '#arakutu' }; };
E.aranan = () => { const l = kacList().reverse(); return arac('Bulamadığın aramalar', l.length ? 'Bu liste yalnız bu cihazda. Kopyalayıp Claude’a yapıştırırsan eksik sayfayı ekleyebilir.' : 'Aradığın bir şey çıkmazsa burada birikir.', l.length ? `<button class="d koyu" data-kackop>Listeyi kopyala</button><ul class="dizi" style="margin-top:14px">${l.map(x => `<li><button class="s" data-yineara="${e(x.s)}"><span><b>${e(x.s)}</b><small>${tarih(x.t)}. Dokun, yeniden ara</small></span>${ik('ileri')}</button></li>`).join('')}</ul><button class="lnk" data-kacsil>Listeyi temizle</button>` : ''); };

/* Araçlar */
const arac = (b, k, ic) => ({ html: `<section class="alan"><div class="ic">${ust('sorular', 'Sorular')}<h1>${b}</h1><p class="can">${k}</p></div></section><section class="kat"><div class="ic">${ic}</div></section>` });
E.yontemler = () => arac('Yöntemler', 'Her yöntem, yanıtladığı soruya bağlı.', `<ul class="dizi">${A.methods.map(m => satir('y-' + m.id, m.name, A.qs.find(q => q.m.includes(m.id)).q)).join('')}</ul>`);
E.vakalar = () => arac('Vakalar', 'Karar ver, sonucunu gör, geri dönüp başka yolu dene.', `<ul class="dizi">${A.cases.map(v => satir('v-' + v.id, v.title, v.student, durumIm(K.vaka.has(v.id)))).join('')}</ul>`);
E.atolyeler = () => arac('Atölyeler', 'Yazarak ve okuyarak el alıştırması.', `<ul class="dizi">${Object.entries(A.work).map(([i, w]) => satir('a-' + i, w.title, w.items.length + ' alıştırma')).join('')}</ul>`);
E.listeler = () => arac('Kontrol listeleri', 'İşin başında aç, tek tek işaretle.', `<ul class="dizi">${A.lists.map(l => satir('l-' + l.id, l.title, l.items.length + ' madde')).join('')}</ul>`);
const kutu = (k, t) => `<label class="isaretli"><input type="checkbox" id="c-${k}" data-isaret="${k}" ${(k[0] === 'c' ? K.liste : K.ilk)[k.slice(2)] ? 'checked' : ''}><span>${e(t)}</span></label>`;
E.l = id => { const l = A.L[id], q = bagSoru(x => x.c.includes(id)); S.yontem[q.id] = 1; kaydet(); return { html: `<section class="alan"><div class="ic">${ust('s2-' + q.id, q.q)}<h1 class="orta">${e(l.title)}</h1></div></section><section class="kat"><div class="ic">${l.items.map((x, i) => kutu('c-' + id + ':' + i, x)).join('')}<div class="sira"><button class="d" data-listesil="${id}">İşaretleri kaldır</button></div></div></section>`, alt: sonra(q) }; };
E.ilk30 = () => arac('İlk otuz gün', 'Yeni bir sınıfa başladığında sırayla yapılacaklar.', A.first.map(w => `<h2 style="margin:26px 0 4px">${e(w.title)}</h2>${w.tasks.map((t, j) => `${kutu(`i-${w.week}:${j}`, t.title)}<details style="margin:-6px 0 6px 38px"><summary class="lnk">Nasıl yaparım?</summary><ol>${t.steps.map(s => `<li style="margin-bottom:.5em">${e(s)}</li>`).join('')}</ol>${(t.topics || []).map(x => `<a class="lnk" href="#k-${x}">${e(A.topics[x].t)}</a>`).join('<br>')}</details>`).join('')}`).join(''));
let SEC = { skill: '', level: '', setting: '' };
E.sec = () => {
  const s = A.sel, et = { skill: ['Ne öğretiyorsun?', s.skills], level: ['Öğrencin şu an nerede?', s.levels], setting: ['Nerede çalışıyorsunuz?', s.settings] }; let o = '';
  if (SEC.skill && SEC.level && SEC.setting) { const r = s.rules.filter(x => x.skill === SEC.skill && x.level === SEC.level), k = r.find(x => x.setting === SEC.setting) || r.find(x => x.setting === '*'); const ip = s.skills.find(x => x.id === SEC.skill).hint; o = `<h2 style="margin-top:32px">${k ? 'Bunlarla başla' : 'Bu birleşim için hazır bir öneri yok'}</h2>${ip ? `<p>${e(ip)}</p>` : ''}${k ? `<ul class="dizi">${k.recommend.map(x => satir('y-' + x.method, A.M[x.method].name, x.why)).join('')}</ul>` : '<p>Ortamı değiştirip dene ya da yöntemlerin tümüne bak.</p><a class="d" href="#yontemler">Yöntemler</a>'}`; }
  return arac('Yöntem seç', 'Üç cevap yeter.', Object.entries(et).map(([k, [b, l]]) => `<label class="et" for="se-${k}">${b}</label><select id="se-${k}" data-se="${k}"><option value="">Seç</option>${l.map(x => `<option value="${x.id}" ${SEC[k] === x.id ? 'selected' : ''}>${e(x.label)}</option>`).join('')}</select>`).join('') + `<div aria-live="polite">${o}</div>`);
};
const terimL = () => terimL.l ??= [...new Map(Object.values(A.topics).flatMap(t => t.k.map(c => [kat(c), c]))).values()].sort((a, b) => a.localeCompare(b, 'tr'));
const terimS = s => { const k = kat(s), l = terimL().filter(c => !k || kat(c).includes(k)); return `<p class="soluk kucuk">${sayi(l.length)} terim${l.length > 120 ? ', ilk 120 tanesi görünüyor. Aramaya yazınca liste daralır' : ''}</p><div class="terim">${l.slice(0, 120).map(c => `<button data-terim="${e(c)}">${e(c)}</button>`).join('')}</div>`; };
E.terimler = () => arac('Terimler', 'Dokun: anlamı, karıştırıldığı terim ve geçtiği konu.', `<label class="et" for="tara" style="margin-top:0">Terim ara</label><input type="search" id="tara" autocomplete="off"><div id="tsonuc" style="margin-top:14px">${terimS('')}</div>`);
async function terim(c) {
  const k = kat(c), ts = Object.entries(A.topics).filter(([, t]) => t.k.some(x => kat(x) === k)), ilk = ts.find(([i]) => location.hash === '#k-' + i) || ts[0], d = await yukle(ilk[1].h).catch(() => null);
  const kr = d ? ts.flatMap(([i]) => d.t[i]?.confused || []).filter(x => kat(x.a) === k || kat(x.b) === k) : [], cu = !kr.length && d ? [d.t[ilk[0]].essence, d.t[ilk[0]].summary, ...d.t[ilk[0]].body.map(b => b.t)].join('\n').split(/(?<=[.!?])\s+|\n+/).find(s => kat(s).includes(k)) : '';
  ac(`<h2>${e(c)}</h2>${kr.map(x => `<p><b>${e(x.a)} ile ${e(x.b)}</b><br>${e(x.diff)}</p>`).join('') || `<p>${e(cu ? cu.replace(/^[-•\d.) ]+/, '') : ilk[1].e)}</p>`}<h3 style="margin-top:18px">Geçtiği konular</h3><ul class="dizi">${ts.slice(0, 6).map(([i, t]) => satir('k-' + i, t.t, Q[t.h].q)).join('')}</ul>`);
}
E.dersler = () => arac('Ders adıyla bul', `${A.courses.length} dersin ${A.say.k} konusu artık soruların altında. Hiçbiri kaybolmadı.`, A.courses.slice().sort((a, b) => a.t.localeCompare(b.t, 'tr')).map(c => { const h = {}; for (const [, t] of Object.entries(A.topics)) if (t.c === c.id) h[t.h] = (h[t.h] || 0) + 1; return `<details style="border-top:1px solid var(--cizgi)"><summary class="lnk" style="color:var(--yazi);text-decoration:none;padding:14px 0">${e(c.t)}</summary><ul class="dizi" style="padding:0 0 12px 14px">${Object.entries(h).map(([k, n]) => satir('s1-' + k, Q[k].q, `${n} konu`)).join('')}</ul></details>`; }).join(''));
function brl(s) {
  const B = A.braille, o = []; let say1 = false; const p = (d, l) => { const v = new Set(d); o.push(`<figure><svg viewBox="0 0 32 46" role="img" aria-label="${e(l)}: ${d.length ? 'noktalar ' + d.join(' ') : 'boş'}">${[1, 2, 3, 4, 5, 6].map(n => `<circle cx="${n < 4 ? 10 : 22}" cy="${9 + (n - 1) % 3 * 14}" r="${v.has(n) ? 5 : 2}" class="${v.has(n) ? 'v' : ''}"/>`).join('')}</svg>${e(l)}</figure>`); };
  for (const h of s) { const k = h.toLocaleLowerCase('tr'); if (/\d/.test(h)) { if (!say1) p(B.number, 'sayı'); say1 = true; p(B.letters[B.digits[h]], h); continue; } say1 = false; if (h === ' ') { p([], 'boşluk'); continue; } const d = { â: 'a', î: 'i', û: 'u' }[k]; if (k !== h) p(B.capital, 'büyük'); if (d) { p(B.accent, 'düzeltme'); p(B.letters[d], h); } else if (B.letters[k]) p(B.letters[k], h); else if (B.punct[h]) p(B.punct[h], h); }
  return o.join('');
}
E.braille = () => arac('Braille yazıcı', 'Kısaltmasız Türkçe Braille.', `<label class="et" for="brk" style="margin-top:0">Yaz</label><input type="text" id="brk" value="Merhaba 5" maxlength="60" autocomplete="off"><div class="brl" id="brs">${brl('Merhaba 5')}</div><ul class="dizi" style="margin-top:24px">${soruSatir(Q['braille-oku'])}${soruSatir(Q['braille-ogret'])}</ul>`);
/* Ayarlar */
const HESAP = { tamam: ['Hesabında da duruyor', 'Bir şey yaptıkça kendiliğinden kaydolur.'], bekle: ['Hesabına bakılıyor', 'Çalışmaya devam edebilirsin.'], hata: ['Şu an yalnız bu cihazda', 'Hesabına ulaşılamadı; bağlantı gelince yeniden denenecek.'], dolu: ['Bir bölümü yalnız bu cihazda', 'Hesaptaki yer doldu. Yedek almayı unutma.'], diger: ['Öteki açık sekme kaydediyor', 'Uygulama başka bir sekmede de açık.'], yok: ['Yalnız bu cihazda', 'Bu adreste kayıtlar hesaba gitmez. Arada bir yedek al.'] };
const secim = (ad, k, l, v) => `<h3 style="margin:24px 0 8px">${ad}</h3><div class="uc" style="grid-template-columns:repeat(${l.length},1fr)" role="group" aria-label="${ad}">${l.map(([x, a, z]) => `<button data-ay="${k}" data-v="${e(JSON.stringify(x))}" aria-pressed="${JSON.stringify(v) === JSON.stringify(x)}">${a}${z ? `<small>${z}</small>` : ''}</button>`).join('')}</div>`;
/* GitHub'daki gizli depoya otomatik yedek (yalnız herkese açık adreste) */
const zaman = t => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
let depoYazi = '', depoForm = { ad: '', tok: '' };
function depoBolum() {
  const s = depo.st, u = '<h2>GitHub’a otomatik yedek</h2>';
  if (!s || depo.yeni) return u + `<p>Kayıtların, yalnız senin görebildiğin gizli bir GitHub deposuna kendiliğinden yazılır.</p><label for="dpad"><b>Depo adı</b></label><input type="text" id="dpad" value="${e(depoForm.ad || s?.repo || '')}" placeholder="örnek: kt-4821" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" style="margin:6px 0 16px"><label for="dptok"><b>Erişim anahtarı</b></label><input type="text" id="dptok" class="sakli" value="${e(depoForm.tok)}" placeholder="github_pat_ ile başlar" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" style="margin:6px 0 0">
    <p id="depodurum" role="status" class="${depoYazi ? 'hatali' : ''}">${e(depoYazi)}</p><div class="sira"><button class="d koyu" data-depobaglan ${depo.calisiyor ? 'disabled' : ''}>${depo.calisiyor ? 'Deneniyor…' : 'Bağla ve dene'}</button>${s ? '<button class="d" data-depovazgec>Vazgeç</button>' : ''}</div>
    <details><summary class="lnk">Anahtar nasıl olmalı, nerede durur?</summary><p>GitHub’da “Fine-grained” anahtar oluştur. Yalnız bu depoyu seç ve yalnız Contents iznini “Read and write” yap. Başka izin verme.</p><p>Anahtar yalnız bu cihazda durur; yedeğe girmez, başka yere gönderilmez. Bu telefonu açabilen biri ya da aynı github.io adresindeki başka bir sayfan anahtara ulaşabilir. O yüzden anahtar yalnız bu depoyu açsın.</p><p>Öğrencinin adını ve kimliğini notlarına yine de yazma.</p></details>`;
  const kotu = !/^(tamam|baglanti|hata)$/.test(depo.durum), sec = /^(cakisma|azaldi)$/.test(depo.durum);
  return u + `<p role="status"><b>${depo.calisiyor ? 'Yedekleniyor…' : depo.durum === 'tamam' ? (kirliMi() ? 'Yeni değişiklikler birazdan yedeklenecek.' : s.sonTamam ? 'Yedek güncel.' : 'Bağlandı. İlk kaydınla birlikte yedek başlayacak.') : kotu ? 'Yedek durdu.' : 'Yedek bekliyor.'}</b> ${depo.calisiyor || depo.durum === 'tamam' ? '' : e(depo.mesaj)}</p><p class="soluk">${s.sonTamam ? `Son başarılı yedek: ${zaman(s.sonTamam)}, ${sayi(s.kac)} kayıt.` : 'Henüz yedek alınmadı.'} Depo: ${e(s.repo)}</p>
    <div class="sira">${sec ? '<button class="d koyu" data-deposec>Seçenekleri göster</button>' : kotu && depo.durum !== 'buyuk' ? '<button class="d koyu" data-depoyeni>Anahtarı ya da depoyu değiştir</button><button class="d" data-depodene>Yeniden dene</button>' : `<button class="d koyu" data-depodene ${depo.calisiyor ? 'disabled' : ''}>Şimdi yedekle</button>`}<button class="d" data-depogeri>GitHub’dan geri yükle</button></div><div class="sira" style="gap:0 22px;margin-top:10px">${kotu && !sec ? '' : '<button class="lnk" data-depoyeni>Anahtarı değiştir</button>'}<button class="lnk" data-depoayir>Bağlantıyı kes</button></div>`;
}
const depoCiz = () => { const k = $('#depo'); if (k && !(depoForm.yaziyor && $('#dptok'))) k.innerHTML = depoBolum(); else if (bu().h === 'bugun' && depo.durum !== depoCiz.son && cizili && !kagit.open) ciz(true); depoCiz.son = depo.durum; };
const depoUyari = () => { const s = depo.st; if (!depo.acik || !s) return ''; const kotu = !/^(tamam|baglanti|hata)$/.test(depo.durum), eski = kirliMi() && s.sonTamam && Date.now() - s.sonTamam > 3 * 864e5; return kotu || eski ? `<section class="serit"><div class="ic"><h2>GitHub yedeği durdu</h2><p>${e(depo.mesaj || 'Üç günden uzun süredir yedek alınamadı.')}</p><a class="lnk" href="#ayarlar">Ayarlar’da bak</a></div></section>` : ''; };
const depoHata = h => duyur(h?.tur ? h.message : 'GitHub’dan cevap alınamadı. Birazdan yeniden dene.');
async function depoTik(d) {
  if ('depobaglan' in d) { if (depo.calisiyor) return; depo.calisiyor = true; depoYazi = ''; depoForm.yaziyor = false; depoCiz(); try { await baglan(depoForm.ad || depo.st?.repo || '', depoForm.tok); depoForm = { ad: '', tok: '' }; depo.yeni = false; depo.calisiyor = false; duyur('Bağlandı. Yedek alınıyor…'); if (await yedekle() === 'cakisma') depoSec(); } catch (h) { depoYazi = h?.tur ? h.message : 'Denenemedi. Bağlantını kontrol et.'; } finally { depo.calisiyor = false; depoCiz(); } }
  else if ('depoyeni' in d) { depo.yeni = true; depoYazi = ''; depoForm = { ad: '', tok: '' }; depoCiz(); }
  else if ('depovazgec' in d) { depo.yeni = false; depoYazi = ''; depoForm = { ad: '', tok: '' }; depoCiz(); }
  else if ('depodene' in d) { const x = await yenidenDene(); if (x === 'tamam') duyur('Yedek güncel.'); }
  else if ('deposec' in d) depoSec();
  else if ('depogeri' in d) depoGeri();
  else if ('depoal' in d) { const u = depoSec.u; if (u) onizle(u.o, u); }
  else if (d.depoeski) { duyur('Yedek getiriliyor…'); try { onizle(await eskiGetir(d.depoeski)); } catch (h) { depoHata(h); } }
  else if ('depoustune' in d) { kapat(); duyur('Yedekleniyor…'); const x = await yedekle({ onay: true }); if (x === 'tamam') duyur('Yedek alındı; önceki yedek tarihli kopyada duruyor.'); }
  else if ('depoayir' in d) ac('<h2>Bağlantı kesilsin mi?</h2><p>Anahtar bu telefondan silinir, otomatik yedek durur. GitHub’daki yedeklerin ve buradaki kayıtların kalır.</p><p class="soluk">Anahtarı GitHub’da da silersen hiç kullanılamaz.</p><div class="sira"><button class="d koyu" data-depokes>Bağlantıyı kes</button></div>');
  else if ('depokes' in d) { kapat(); await ayir(); depoCiz(); duyur('Anahtar bu telefondan silindi.'); }
}
async function depoSec() {
  duyur('Depodaki yedeğe bakılıyor…'); let u; try { u = await sonYedek(); } catch (h) { return depoHata(h); }
  if (!u) { await yenidenDene(); return; }
  const b = kacKayit(await exportAll(ctx.store)); depoSec.u = u;
  ac(`<h2>Hangisi kalsın?</h2><p>GitHub’daki yedek: <b>${sayi(u.kac)} kayıt</b>${u.o.exportedAt ? ', ' + zaman(u.o.exportedAt) : ''}.<br>Bu telefonda: <b>${sayi(b)} kayıt</b>.</p>${u.ok ? '' : '<p>GitHub’daki yedek okunamıyor; birleştirilemez.</p>'}<p class="soluk">Emin değilsen birleştir: iki taraftaki kayıtlar da kalır.</p><div class="sira">${u.ok ? '<button class="d koyu" data-depoal>GitHub’dakini aç ve birleştir</button>' : ''}<button class="d" data-depoustune>Bu telefondakini yaz</button></div><p class="soluk kucuk">Bu telefondakini yazarsan GitHub’daki yedek silinmez, tarihli bir kopyaya alınır.</p>`);
}
async function depoGeri() {
  duyur('Yedekler getiriliyor…'); let u, l; try { u = await sonYedek(); l = await eskiler(); } catch (h) { return depoHata(h); }
  if (!u && !l.length) return ac('<h2>GitHub’da yedek yok</h2><p>Bu depoya henüz yedek yazılmamış. Depo adını kontrol et.</p>');
  depoSec.u = u; ac(`<h2>GitHub’dan geri yükle</h2><ul class="dizi">${u ? `<li><button class="s" data-depoal><span><b>Son yedek</b><small>${u.o.exportedAt ? zaman(u.o.exportedAt) + ', ' : ''}${sayi(u.kac)} kayıt</small></span>${ik('ileri')}</button></li>` : ''}${l.map(x => `<li><button class="s" data-depoeski="${e(x.yol)}"><span><b>${new Date(x.gun + 'T12:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</b><small>${x.onceki ? 'Üzerine yazılmadan önceki kopya, ' : ''}${x.kb} KB</small></span>${ik('ileri')}</button></li>`).join('')}</ul>`);
}

E.ayarlar = async () => {
  const s = ctx.settings, h = HESAP[cloud.phase] || HESAP.yok, lb = s.lastBackupAt, gz = (s.gizli || []).filter(q => Q[q]), gv = await guvenlikListe(); prepareSave();
  return { html: `<section class="alan"><div class="ic">${ust('bugun')}<h1>Ayarlar</h1></div></section><section class="kat"><div class="ic"><h2>Görünüm</h2>${secim('Renk', 'gorunum', [['cam', 'Çam', 'koyu yeşil'], ['murdum', 'Mürdüm', 'açık'], ['gece', 'Gece', 'karanlıkta']], s.gorunum || 'cam')}${secim('Yazı boyu', 'fontScale', [[1, 'Orta'], [1.18, 'Büyük'], [1.36, 'Çok büyük']], s.fontScale || 1)}${secim('Satır arası', 'lineHeight', [['normal', 'Normal'], ['genis', 'Geniş']], s.lineHeight || 'normal')}${secim('Harf arası', 'letterSpacing', [[false, 'Normal'], [true, 'Geniş']], !!s.letterSpacing)}</div></section>
  <section class="kat"><div class="ic"><h2>Tekrar</h2>${secim('Ne kadarını hatırlamak istersin?', 'retention', [[.85, 'Çoğunu', 'daha az kart'], [.9, 'Neredeyse hepsini', 'önerilen'], [.94, 'Hepsini', 'daha çok kart']], s.retention)}${secim('Bir günde en çok', 'reviewCap', [[30, '30 kart'], [60, '60 kart'], [150, '150 kart']], s.reviewCap)}</div></section>
  <section class="kat"><div class="ic"><h2>Kayıtların</h2>${depo.st ? '<p>Bu cihazda durur, bir kopyası da gizli GitHub deponda. İstersen ayrıca dosya olarak da saklayabilirsin.</p>' : `<p><b id="hesap">${h[0]}.</b> <span id="hesap2">${h[1]}</span></p>`}<p class="soluk">${lb ? 'Son yedek dosyasını ' + tarih(lb) + ' aldın.' : 'Henüz yedek dosyası almadın.'}</p><div class="sira"><button class="d koyu" data-yedek>Yedek al</button><button class="d" data-yedekyukle>Yedekten yükle</button>${cloud.phase === 'yok' ? '' : '<button class="d" data-esitle>Şimdi eşitle</button>'}</div><input type="file" id="yd" accept=".json,application/json" class="gor" tabindex="-1" aria-label="Yedek dosyası">${gv.length ? `<details><summary class="lnk">Cihazdaki güvenlik kopyaları</summary><ul class="dizi">${gv.map(g => `<li><button class="s" data-guv="${e(g.ad)}"><span><b>${e(g.ad)}</b><small>${tarih(g.at)}. Dokununca geri yükleyebilirsin</small></span>${ik('ileri')}</button></li>`).join('')}</ul></details>` : ''}</div></section>
  ${depo.acik ? `<section class="kat" id="depobol"><div class="ic" id="depo">${depoBolum()}</div></section>` : ''}
  <section class="kat"><div class="ic"><h2>Gizlediğin sorular</h2>${gz.length ? `<ul class="dizi">${gz.map(q => `<li><button class="s" data-geriac="${q}"><span><b>${e(Q[q].q)}</b><small>Geri getir</small></span></button></li>`).join('')}</ul>` : '<p class="soluk">Gizlediğin soru yok. Bir sorunun ilk sayfasının sonundan gizleyebilirsin; kayıtların silinmez.</p>'}</div></section>
  <section class="kat"><div class="ic"><h2>Uygulama hakkında</h2><p>${sayi(A.say.k)} konu, ${sayi(A.say.s)} test sorusu, ${sayi(A.say.kart)} kart, ${A.cases.length} vaka ve ${A.methods.length} yöntem. Gizlilik: yazdıkların yalnız bu cihazda${cloud.phase === 'yok' ? '' : ' ve kendi hesabında'}${depo.st ? ' ve bağladığın gizli GitHub deposunda' : ''} durur.</p><p class="soluk kucuk">Sürüm ${SURUM}. Yazı tipleri: Young Serif, Figtree, Familjen Grotesk (SIL Açık Yazı Tipi Lisansı).</p><ul class="dizi">${dgSatir('')}${satir('hatalar', 'Bildirdiğin hatalar', '')}</ul></div></section>` };
};
/* İşaretli ayrıntı yoksa satır görünmez; içeriğe eklenince kendiliğinden döner */
const dgSatir = alt => A.dg.length ? satir('dogrulanacak', 'Doğrulanacak ayrıntılar', alt) : '';
E.dogrulanacak = () => { if (!A.dg.length) return arac('Doğrulanacak ayrıntılar', 'Şu an işaretli bir ayrıntı yok.', ''); const g = {}; for (const v of A.dg) (g[v[0]] ??= []).push(v[1]); return arac('Doğrulanacak ayrıntılar', 'Resmî kaynaktan görülemeyen ayrıntılar. Rapora ya da yazıya koymadan önce kaynağına bak.', Object.entries(g).map(([t, l]) => `<div class="cift"><a class="lnk" href="#k-${t}">${e(A.topics[t].t)}</a><ul class="kucuk">${l.map(x => `<li>${e(x)}</li>`).join('')}</ul></div>`).join('')); };
E.hatalar = async () => { const { list } = await getKV('hatalar', { list: [] }); return arac('Bildirdiğin hatalar', list.length ? 'Listeyi kopyalayıp Claude’a yapıştırırsan düzeltebilir.' : 'Bir konuda ya da soruda yanlış görürsen altındaki “hata var” düğmesine dokun.', list.length ? `<button class="d koyu" data-hkop>Listeyi kopyala</button>${list.slice().reverse().map(x => `<div class="kayit"><p style="margin:0"><b>${e(x.title || x.ref || '')}</b> <span class="soluk kucuk">${tarih(x.at)}</span></p><p>${e(x.text)}</p><button class="lnk" data-hsil="${e(x.id)}">Sil</button></div>`).join('')}` : ''); };

/* ---------- Çizim */
let sira1 = 0;
function gecerli(r, p) { return E[r] && !! ({ o: A.D, s1: Q, s2: Q, s3: Q, s4: Q, p: Q, nasil: Q, sonra: Q, k: A.topics, pk: A.topics, y: A.M, v: A.V, a: A.work, l: A.L }[r] || { '': 1 })[p]; }
/* Çift dokunuş korunur: ekran değişirken ya da yeni açılmışken ilerleten düğme ikinci kez iş yapmaz */
let dokundu = false; for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { dokundu = true; }, { capture: true, once: true });
let hedef = null; /* aramadan gelince sayfanın eşleşen yerinde açılır */
let mesgul = false, cizAn = 0, ilerledi = false;
const ILERLET = ['okudum', 'cevap', 'kart', 'karar', 'sonraki', 'cevir', 'devamv', 'bitir', 'dene', 'kendi', 'atson', 'yukle', 'gizle', 'yeniden', 'yenitekrar'];
async function ciz(ayni) {
  const b = bu(), [r, p] = parca(b.h), no = ++sira1; cizili = false; mesgul = true;
  const yavas = setTimeout(() => { if (no === sira1) duyur('Açılıyor…'); }, 500);
  let o; try { o = await E[r](p); } catch (h) { console.error(h); o = { html: `<section class="alan"><div class="ic">${ust('bugun')}<h1 class="orta">Bu sayfa açılamadı</h1><p class="can">İnternet bağlantını kontrol et, sonra yeniden dene.</p></div></section><section class="kat"><div class="ic"><button class="d" data-tazele>Yeniden dene</button></div></section>` }; }
  clearTimeout(yavas); if (no !== sira1) return;
  const y = ayni ? scrollY : b.y || 0; b.say = o.say || '';
  document.body.classList.toggle('tamekran', !!o.tamekran); document.body.classList.toggle('soruda', !!b.q);
  main.innerHTML = (b.q ? cubuk() : '') + o.html; alt.innerHTML = o.alt ?? (o.yer ? altYer(o.yer) : '');
  yerler.innerHTML = `<span class="logo">${yer}</span><b>Özel eğitim</b>${YER.map(([u, a]) => `<a href="#${u}" ${u === o.yer ? 'aria-current="page"' : ''}>${a}</a>`).join('')}<a href="#ara">Ara</a><a href="#ayarlar">Ayarlar</a>`;
  document.title = ($('h1', main)?.textContent || 'Özel eğitim') + ' | Özel Eğitim';
  document.documentElement.style.setProperty('--cb', ($('#cubuk')?.offsetHeight || 0) + 'px');
  scrollTo(0, y); dk = o.dk || 0;
  if (hedef) { const x = hedef.h === b.h && $('#b-' + hedef.c); hedef = null; if (x && !x.matches('.oz')) { scrollTo(0, x.getBoundingClientRect().top + scrollY - ($('#cubuk')?.offsetHeight || 0) - 14); x.classList.add('geldin'); } }
  if (!ayni) { if (o.odak && innerWidth > 900) $(o.odak)?.focus(); else main.focus({ preventScroll: true }); }
  if (o.sonuc) { const h = $('.hukum'), ust1 = $('#cubuk').offsetHeight; main.style.paddingBottom = h.offsetHeight + 24 + 'px'; h.focus({ preventScroll: true }); const y1 = $('.y1,.d1', main); if (y1 && ayni) { const c = y1.getBoundingClientRect(), bos = innerHeight - h.offsetHeight; if (c.bottom > bos || c.top < ust1) scrollBy(0, c.top - Math.max(ust1 + 10, (bos + ust1 - c.height) / 2)); } } else main.style.paddingBottom = '';
  cizili = true; mesgul = false; if (!ayni || ilerledi) cizAn = Date.now(); ilerledi = false; if (!ayni) yerTut(); kalan();
}
/* Okurken: bu konudan kaç dakika kaldığı sıradaki adım düğmesinde yazar */
let dk = 0, bekle1 = 0;
function kalan() { const k = $('#kalan'), a = $('article.oku'); if (!k || !a || !dk) return; const c = a.getBoundingClientRect(), g = Math.min(1, Math.max(0, (innerHeight - 90 - c.top) / c.height)), n = Math.ceil(dk * (1 - g)); k.textContent = (g > .97 ? 'Konunun sonu, ' : `${n} dakika kaldı, `) + k.dataset.ek; }
addEventListener('scroll', () => { if (!bekle1) bekle1 = setTimeout(() => { bekle1 = 0; if (cizili) { yerTut(); kalan(); } }, 150); }, { passive: true });
addEventListener('pagehide', () => { yerTut(); notlariYaz(); kaydet(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { yerTut(); notlariYaz(); kaydet(); } });

/* ---------- Dokunuşlar */
document.addEventListener('click', o => {
  const el = o.target.closest('button,a'); if (!el) return; const d = el.dataset;
  if (el.id === 'atla') { o.preventDefault(); main.focus(); return; }
  if (ILERLET.some(k => k in d)) { if (mesgul || Date.now() - cizAn < 280) return; ilerledi = true; }
  if ('geri' in d) return geri();
  if ('cik' in d) return git('bugun');
  if (el.tagName === 'A') {
    const h = el.getAttribute('href'); if (!h?.startsWith('#')) return; o.preventDefault(); const u = h.slice(1);
    if (d.ac) { S.acik = d.ac; kaydet(); git(u); setTimeout(() => $(`[data-alan="${d.ac}"]`)?.scrollIntoView({ block: 'start' }), 80); return; }
    if (!S.basladi && u !== 'ara' && u !== 'acilis') { S.basladi = true; const m = u.match(/^s1-(.+)/); if (m) S.aktif = m[1]; kaydet(); }
    /* Sorunun içindeyken başka soruya kayılmaz: önce sorulur, yer saklanır */
    if (bu().q && evreMi(u) && parca(u)[1] !== bu().q) { const q = Q[parca(u)[1]]; return ac(`<h2>${e(q.q)}</h2><p>${e(q.can)}</p><p class="soluk">Bu başka bir soru. Geçersen kaldığın yer Bugün ekranında saklanır.</p><div class="sira">${S.sira.includes(q.id) || S.aktif === q.id ? '' : `<button class="d" data-sirala="${q.id}">Sonrası için sıraya al</button>`}<button class="d koyu" data-gec="${q.id}">Bu soruya geç</button></div>`); }
    if ('devam' in d) { const y = S.yer.y; git(u, true); bu().y = y; ciz(); return; }
    if (d.as) hedef = { h: u, c: d.as };
    return git(u, 'ana' in d);
  }
  if (d.gec) return git('s1-' + d.gec);
  if (d.sirala) { S.sira.push(d.sirala); kaydet(); kapat(); return duyur('Sıraya alındı. Bugün ekranında bekliyor.'); }
  if (d.basla) { S.basladi = true; S.aktif = d.basla; kaydet(); M = [{ h: 'bugun' }]; history.replaceState({ d: 0 }, '', '#bugun'); git('s1-' + d.basla); }
  else if ('gez' in d) { S.basladi = true; S.aktif ??= 'neden'; kaydet(); git('bugun'); }
  else if (d.alan) { S.acik = S.acik === d.alan ? '' : d.alan; kaydet(); $$('[data-alan]').forEach(b => { const a = b.dataset.alan === S.acik; b.setAttribute('aria-expanded', a); b.nextElementSibling.hidden = !a; }); const t = el.getBoundingClientRect().top; if (t < 0) el.scrollIntoView({ block: 'start' }); }
  else if (d.aktif) { if (S.aktif && S.aktif !== d.aktif && !S.sira.includes(S.aktif)) S.sira.unshift(S.aktif); S.sira = S.sira.filter(x => x !== d.aktif); S.aktif = d.aktif; kaydet(); ciz(true); duyur('Haftanın sorusu değişti. Eskisi sırada bekliyor.'); }
  else if (d.sira) { S.sira.push(d.sira); kaydet(); ciz(true); duyur('Sıraya alındı. Bugün ekranında bekliyor.'); }
  else if (d.okudum) { const s = konudanSonra(d.okudum); if (!okundu(d.okudum)) { setTopicState(d.okudum, { status: 'done', doneAt: Date.now(), startedAt: tstate(d.okudum).startedAt || Date.now() }); introduceCards(d.okudum); } R = null; git(s.u, true); }
  else if (d.dene) dene(d.dene, d.ne);
  else if (d.kendi) { const v = $('#kendi').value.trim(); if (!v) { duyur('Önce adımını yaz.'); $('#kendi').focus(); } else { delete S.taslak['kendi-' + d.kendi]; dene(d.kendi, v); } }
  else if (d.vazgec) { S.deneme = S.deneme.filter(x => x.id !== d.vazgec); kaydet(); ciz(true); }
  else if (d.son) { S.taslak['son-' + bu().q] = d.son; kaydet(); $$('[data-son]').forEach(b => b.setAttribute('aria-pressed', b === el)); }
  else if (d.bitir) { const id = d.bitir, s = S.taslak['son-' + id], x = S.deneme.find(k => k.s === id && !k.sonuc); if (!s) return duyur('Önce nasıl gittiğini seç.'); Object.assign(x, { sonuc: s, not: (S.taslak['ne-' + id] || '').trim(), t: Date.now() }); delete S.taslak['son-' + id]; delete S.taslak['ne-' + id]; kaydet(); git('sonra-' + id, true); }
  else if (d.karar) { const g = E.v.d, c = A.V[g.id].nodes[g.n].choices[d.karar]; g.yol.push([g.n, c]); g.n = c.next; g.bekle = true; ciz(true); scrollTo(0, 0); }
  else if ('devamv' in d) { E.v.d.bekle = false; ciz(true); scrollTo(0, 0); }
  else if ('vbas' in d) { E.v.d = null; ciz(true); scrollTo(0, 0); }
  else if ('atac' in d) { E.a.g.ac = true; ciz(true); }
  else if (d.ats) { E.a.g.s = +d.ats; ciz(true); }
  else if (d.atson) { S.atolye[d.atson] = (S.atolye[d.atson] || 0) + 1; kaydet(); ciz(true); scrollTo(0, 0); }
  else if (d.sik) { P.sik = +d.sik; ciz(true); $(`[data-sik="${d.sik}"]`)?.focus({ preventScroll: true }); }
  else if (d.dz) { const i = P.sr.indexOf(d.dz); i >= 0 ? P.sr.splice(i) : P.sr.push(d.dz); ciz(true); }
  else if (d.cevap) cevapla(d.cevap === '1');
  else if ('sonraki' in d) { P.i++; P.t0 = Date.now(); P.c = P.sik = P.dz = P.sr = P.sg = P.es = null; ciz(true); scrollTo(0, 0); main.focus({ preventScroll: true }); }
  else if ('yeniden' in d) { P = null; ciz(); }
  else if ('cevir' in d) { R.ac = true; ciz(true); }
  else if (d.kart) { const c = R.k[R.i]; gradeCard(c.id, +d.kart); if (d.kart === '1') { R.zor.add(c.id); if (!c.ikinci) R.k.push({ ...c, ikinci: 1 }); } R.i++; R.ac = false; ciz(true); scrollTo(0, 0); }
  else if ('yenitekrar' in d) { R = null; ciz(); }
  else if (d.terim) terim(d.terim);
  else if ('bolumler' in d) ac(`<h2>Bu sayfada</h2><ul class="dizi">${E.k.bol.map(([i, a]) => `<li><button class="s" data-kapat data-bol="${i}"><span>${e(a)}</span></button></li>`).join('')}</ul>`);
  else if (d.bol) setTimeout(() => $('#b-' + d.bol)?.scrollIntoView({ block: 'start' }), 120);
  else if ('yazi' in d) ac(`<h2>Yazı boyu</h2><div class="uc">${[[1, 'Orta'], [1.18, 'Büyük'], [1.36, 'Çok büyük']].map(([n, a]) => `<button data-olcek="${n}" aria-pressed="${(ctx.settings.fontScale || 1) === n}">${a}</button>`).join('')}</div>`);
  else if (d.olcek) { saveSettings({ fontScale: +d.olcek }); gorunum(); $$('[data-olcek]').forEach(b => b.setAttribute('aria-pressed', b === el)); }
  else if (d.ay) { saveSettings({ [d.ay]: JSON.parse(d.v) }); gorunum(); $$(`[data-ay="${d.ay}"]`).forEach(b => b.setAttribute('aria-pressed', b === el)); }
  else if (d.gizle) { saveSettings({ gizli: [...new Set([...(ctx.settings.gizli || []), d.gizle])] }); if (S.aktif === d.gizle) S.aktif = gorunen()[0]?.id || null; S.sira = S.sira.filter(x => x !== d.gizle); if (S.yer?.q === d.gizle) S.yer = null; cizili = false; kaydet(); git('sorular'); duyur('Gizlendi. Ayarlar ekranından geri getirebilirsin.'); }
  else if (d.geriac) { saveSettings({ gizli: ctx.settings.gizli.filter(x => x !== d.geriac) }); ciz(true); duyur('Soru yerine döndü.'); }
  else if (d.dg) ac(`<h2>Doğrulanacak ayrıntı</h2><p>Bu satırdaki şu nokta resmî ya da ilk kaynağından görülemedi:</p><ul>${d.dg.split(',').map(i => `<li>${e(E.k.t.verify[i])}</li>`).join('')}</ul><p class="soluk">Öğrenmek için güvenle okuyabilirsin. Rapora ya da resmî yazıya koymadan önce kaynağına bak.</p>`);
  else if ('dinle' in d) sesAc($('article.oku'), duyur, () => $('#cubuk')?.offsetHeight || 0);
  else if ('pdf' in d) pdf(E.k.t, el);
  else if (d.hata) ac(`<h2>Ne yanlış?</h2><label class="gor" for="hy">Hata notu</label><textarea id="hy" rows="4" placeholder="Kısaca yaz"></textarea><div class="sira"><button class="d koyu" data-hyaz="${d.hata}">Kaydet</button></div>`);
  else if (d.hyaz) { const v = $('#hy').value.trim(); if (!v) return $('#hy').focus(); getKV('hatalar', { list: [] }).then(r => putKV('hatalar', { list: [...r.list, { id: 'h' + Date.now().toString(36), at: Date.now(), kind: d.hyaz[0] === 'q' ? 'soru' : 'konu', ref: d.hyaz, title: d.hyaz[0] === 'q' ? ctx.qIndex[d.hyaz]?.stem.slice(0, 120) : d.hyaz[0] === 'o' ? A.D[d.hyaz.slice(2)]?.[3] : A.topics[d.hyaz]?.t, text: v.slice(0, 2000) }] })); kapat(); duyur('Kaydedildi. Defterim ekranında duruyor.'); }
  else if (d.hsil) getKV('hatalar', { list: [] }).then(r => putKV('hatalar', { list: r.list.filter(x => x.id !== d.hsil) })).then(() => ciz(true));
  else if ('hkop' in d) getKV('hatalar', { list: [] }).then(r => kopya(r.list.map(x => `- ${x.ref || ''} ${x.title || ''}: ${x.text}`).join('\n')));
  else if ('yedek' in d) yedekAl();
  else if ('yedekyukle' in d) $('#yd').click();
  else if ('esitle' in d) { duyur('Eşitleniyor…'); syncNow().then(o => { duyur(o ? 'Kayıtların hesabınla aynı.' : 'Şu an hesabına ulaşılamadı.'); }); }
  else if (d.guv) guvenlikListe().then(l => { const g = l.find(x => x.ad === d.guv); if (g) onizle(g.y); });
  else if (d.yukle) yukleYedek(d.yukle);
  else if ('yenile' in d) location.reload();
  else if (Object.keys(d).some(x => /^depo/.test(x))) depoTik(d);
  else if (d.listesil) { const l = Object.keys(K.liste).filter(k => k.startsWith(d.listesil + ':')); l.forEach(k => delete K.liste[k]); vYaz('checklists', l.map(k => [k, undefined])); ciz(true); }
  else if ('tazele' in d) ciz();
  else if (d.kay) { const x = $('#' + d.kay); scrollTo({ top: x.getBoundingClientRect().top + scrollY - 16 }); x.focus({ preventScroll: true }); }
  else if ('atur' in d) { ARATUR = d.atur; araYaz(); $(`[data-atur="${ARATUR}"]`)?.focus({ preventScroll: true }); }
  else if ('kacti' in d) { kacir(ARA); duyur('Not ettim. Defterim’de “Bulamadığın aramalar” altında.'); }
  else if ('kackop' in d) kopya(kacList().map(x => '- ' + x.s).join('\n'));
  else if ('kacsil' in d) { try { localStorage.removeItem('oe-bulunamayan'); } catch { } ciz(true); }
  else if (d.yineara) { ARA = d.yineara; ARATUR = ''; git('ara'); }
  else if ('kopyala' in d) kopya($('#ykop').value);
});
function dene(s, ne) { S.deneme = S.deneme.filter(x => x.s !== s || x.sonuc); S.deneme.push({ id: 'd' + Date.now(), s, ne, t: Date.now() }); if (!S.aktif) S.aktif = s; kaydet(); if (parca(bu().h)[0] === 's4') { bu().y = 0; ciz(); } duyur('Dene aşamasına ve Bugün ekranına kondu. Yerin değişmedi.'); }
document.addEventListener('input', o => {
  const t = o.target;
  if (t.dataset.taslak) { S.taslak[t.dataset.taslak] = t.value; kaydetYerel(); }
  else if (t.dataset.not) { bekNot = [t.dataset.not, t.value]; clearTimeout(notZ); notZ = setTimeout(notlariYaz, 700); }
  else if (t.id === 'dpad' || t.id === 'dptok') { depoForm[t.id === 'dpad' ? 'ad' : 'tok'] = t.value; depoForm.yaziyor = true; }
  else if (t.id === 'arakutu') { ARA = t.value; clearTimeout(aZ); aZ = setTimeout(araYaz, 110); }
  else if (t.id === 'tara') $('#tsonuc').innerHTML = terimS(t.value);
  else if (t.id === 'brk') $('#brs').innerHTML = brl(t.value);
});
document.addEventListener('change', o => {
  const t = o.target;
  if (t.id === 'yd') { const f = t.files[0]; t.value = ''; if (f) f.text().then(x => onizle(JSON.parse(x))).catch(() => duyur('Bu dosya okunamadı. Uygulamanın verdiği yedek dosyasını seç.')); }
  else if (t.dataset.isaret) { const [tk, id] = [t.dataset.isaret[0], t.dataset.isaret.slice(2)], m = tk === 'c' ? K.liste : K.ilk; if (t.checked) m[id] = true; else delete m[id]; vYaz(tk === 'c' ? 'checklists' : 'first30', [[id, t.checked || undefined]]); }
  else if (t.dataset.es) { P.es[t.dataset.es] = t.value; ciz(true); }
  else if (t.dataset.se) { SEC[t.dataset.se] = t.value; const i = t.id; ciz(true).then(() => $('#' + i).focus({ preventScroll: true })); }
});

/* ---------- Not, dosya, yedek */
let bekNot = null, notZ = 0;
function notlariYaz() { if (!bekNot) return; const [t, v] = bekNot; bekNot = null; clearTimeout(notZ); saveNote('not:' + t, v, { kind: 'konu', ref: t, title: A.topics[t]?.t }); }
async function kopya(x) { try { await navigator.clipboard.writeText(x); duyur('Kopyalandı.'); } catch { ac(`<h2>Metni seçip kopyala</h2><label class="gor" for="ykop">Metin</label><textarea id="ykop" rows="8" readonly>${e(x)}</textarea>`); } }
async function pdf(t, el) {
  if (el.disabled) return; el.disabled = true; duyur('PDF hazırlanıyor…');
  try { const b = await topicPDF(t, { course: Q[A.topics[t.id].h].q, full: true }); pdf.b = [fileName(t.title) + '.pdf', b]; ac(`<h2>PDF hazır</h2><p>${e(t.title)}, ${Math.max(1, Math.round(b.size / 1024))} KB.</p><div class="sira"><button class="d koyu" id="pk">Dosyayı kaydet</button></div>`); $('#pk').onclick = () => saveFile(...pdf.b).then(s => { kapat(); if (s === 'yok') duyur('Bu görünüm dosya kaydetmeye izin vermiyor. Uygulamayı kendi adresinden açıp dene.'); }); }
  catch (h) { console.error(h); duyur('PDF hazırlanamadı. Bağlantını kontrol edip yeniden dene.'); } finally { el.disabled = false; }
}
async function yedekAl() {
  notlariYaz(); kaydet(); const x = JSON.stringify(await exportAll(ctx.store)), s = await saveFile(`ozel-egitim-yedek-${new Date().toLocaleDateString('sv')}.json`, new Blob([x], { type: 'application/json' }));
  if (s === 'tamam') { await saveSettings({ lastBackupAt: Date.now() }); if (bu().h === 'ayarlar') ciz(true); duyur('Yedek dosyası hazır. iCloud Drive gibi güvenli bir yerde sakla.'); }
  else if (s === 'yok') { ac(`<h2>Yedeği kopyala</h2><p>Bu görünüm dosya kaydetmeye izin vermiyor. Metni kopyalayıp bir nota yapıştır.</p><label class="gor" for="ykop">Yedek metni</label><textarea id="ykop" rows="5" readonly></textarea><div class="sira"><button class="d koyu" data-kopyala>Kopyala</button></div>`); $('#ykop').value = x; }
}
let gelen = null, gelenDepo = null;
function onizle(o, dp = null) {
  gelenDepo = dp;
  const v = validate(o); if (!v.ok) return ac(`<h2>Bu yedek yüklenemiyor</h2><p>${e(v.errors.join(' '))}</p>`);
  gelen = o; const c = v.counts;
  ac(`<h2>Yedeği yükle</h2><p>${o.exportedAt ? e(new Date(o.exportedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })) + ' tarihli yedek: ' : ''}${c.topics} konu, ${c.attempts} cevap, ${c.cards} kart, ${c.notes} not.${v.skipped ? ` ${v.skipped} bozuk kayıt atlanacak.` : ''}</p><p class="soluk">Birleştirirsen buradaki kayıtların da kalır. Değiştirirsen yerini yedek alır; önce cihazda bir güvenlik kopyası saklanır.</p><div class="sira"><button class="d koyu" data-yukle="merge">Birleştir</button><button class="d" data-yukle="replace">Değiştir</button></div>`);
}
async function yukleYedek(m) {
  const o = gelen, dp = gelenDepo; gelen = gelenDepo = null; if (!o) return; kapat(); duyur('Yedek yükleniyor…');
  try {
    if (m === 'replace') await guvenlikAl(ctx.store, 'Yedek yüklemeden önce');
    await duringImport(async () => { await importAll(ctx.store.raw, o, m); await migrate(ctx.store, null); await loadState(); }, m === 'replace');
    if (m === 'replace') { S.yer = null; kaydetYerel(); } await yolOku(); S.basladi = true; kaydet(); if (dp) await alindi(dp); else degisti(); gorunum(); R = P = null; ciz(true); duyur('Yedek yüklendi.');
  } catch (h) { console.error(h); duyur('Yedek yüklenemedi; kayıtların olduğu gibi duruyor.'); }
}

/* ---------- Açılış */
const SURUM = '27';
let yeniSurum = false;
/* Yer ekranındayken ve bir şey yazılmıyorken dışarıdan gelen değişiklik ekrana yansır */
const yenile = async () => { await yolOku(); gorunum(); if (A && cizili && !kagit.open && !P?.c && !/^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement?.tagName) && /^(bugun|sorular|defter|ayarlar|acilis|s[1-4]-.*)$/.test(bu().h)) { if (bu().h === 'acilis' && S.basladi) { M = [{ h: 'bugun' }]; history.replaceState({ d: 0 }, '', '#bugun'); } ciz(true); } };
function sekmeler() {
  if (typeof BroadcastChannel === 'undefined' || ctx.store.kind !== 'idb') { ctx.onWrite = (s, v) => { onLocalWrite(s, v); degisti(); }; return; }
  const ch = new BroadcastChannel('ozel-egitim-ogrenme'); let g = 0, a = 0;
  ctx.onWrite = (s, v) => { onLocalWrite(s, v); if (s === 'kv' && v?.key === 'bulut') return; degisti(); clearTimeout(g); g = setTimeout(() => ch.postMessage('yazildi'), 150); };
  ch.onmessage = () => { clearTimeout(a); a = setTimeout(async () => { await loadState(); onOtherTab(); yenile(); }, 250); };
}
const ESKI = { mufredat: 'sorular', saha: 'sorular', gelisim: 'defter' };
async function basla() {
  try { await boot(); } catch (h) { console.error(h); main.innerHTML = '<p class="yukle">Uygulama açılamadı. Bağlantını kontrol et; kayıtların silinmez.<br><br><button class="d" data-yenile>Yeniden dene</button></p>'; return; }
  const d = A = ctx.index; A.M = Object.fromEntries(d.methods.map(x => [x.id, x])); A.V = Object.fromEntries(d.cases.map(x => [x.id, x])); A.D = Object.fromEntries(d.dl.map(x => [x[0], x])); A.L = Object.fromEntries(d.lists.map(x => [x.id, x])); d.qs.forEach(q => Q[q.id] = q); A.say.dg = A.dg.length;
  await yolOku(); gorunum(); sekmeler(); ctx.onStorageError = m => duyur(m);
  /* Eski uygulamadan ilk geçiş: önce güvenlik kopyası; gizli derslerin soruları gizlenir */
  if (!ctx.settings.yeniYapi && (Object.keys(ctx.topicState).length || ctx.attempts.length || ctx.settings.onboarded)) {
    try { await guvenlikAl(ctx.store, 'Yeni tasarımdan önce'); } catch (h) { console.error(h); }
    const g = new Set([...(ctx.settings.hidden || []), ...(ctx.settings.deleted || [])]);
    await saveSettings({ yeniYapi: 1, gizli: g.size ? d.qs.filter(q => q.t.every(t => g.has(d.topics[t].c))).map(q => q.id) : [] });
  }
  if (S.yer && !Q[S.yer.q]) S.yer = null;
  if (location.search === '?yeni') history.replaceState(null, '', location.pathname + location.hash);
  const h0 = decodeURIComponent(location.hash.slice(1)), h = ESKI[h0] || h0, d0 = history.state?.d; let es = []; try { es = JSON.parse(sessionStorage.getItem(ANAHTAR + '-yol') || '[]'); } catch { }
  const tamam = es.length && es.every(x => x && gecerli(...parca(x.h)) && (!x.q || Q[x.q]));
  if (tamam && d0 != null && es[Math.min(d0, es.length - 1)].h === h) M = es.slice(0, d0 + 1);
  else { const y = yol(!S.basladi && (!h || h === 'bugun') ? 'acilis' : h && gecerli(...parca(h)) ? h : 'bugun'); M = y; y.forEach((x, i) => history[i ? 'pushState' : 'replaceState']({ d: i }, '', '#' + x.h)); }
  sakla(); window.__yol = () => M; window.__cizili = () => cizili;
  const ilk = startCloud({ status: () => { const x = HESAP[cloud.phase] || HESAP.yok; if ($('#hesap')) { $('#hesap').textContent = x[0] + '.'; $('#hesap2').textContent = x[1]; } }, changed: () => { ctx.onWrite?.('kv', null); yenile(); } });
  if (!S.basladi && cloud.phase === 'bekle') await Promise.race([ilk.then(yolOku), new Promise(o => setTimeout(o, 4000))]);
  if (S.basladi && bu().h === 'acilis') { M = [{ h: 'bugun' }]; history.replaceState({ d: 0 }, '', '#bugun'); }
  if (document.querySelector('meta[name=yedek][content=github]') && ctx.store.kind === 'idb') await depoKur(() => ctx.store, depoCiz);
  await ciz(); window.__hazir = true;
  if (!/firefox/i.test(navigator.userAgent)) try { await navigator.storage?.persist?.(); } catch { }
  if ('serviceWorker' in navigator) try {
    const vardi = !!navigator.serviceWorker.controller, r = await navigator.serviceWorker.register('sw.js');
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!vardi) return; yeniSurum = true; if (!dokundu) location.reload(); else if (bu().h === 'bugun') ciz(true); else duyur('Yeni sürüm indi. Uygulamadan çıkıp dönünce açılacak.'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (yeniSurum && !/TEXTAREA|INPUT/.test(document.activeElement?.tagName) && !$('dialog')?.open) return location.reload(); r.update().catch(() => { }); });
  } catch { }
}
basla();
