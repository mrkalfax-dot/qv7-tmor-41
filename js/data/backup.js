// Yedekleme: tek dosya JSON. İçe aktarmada önce doğrulama ve önizleme.
import { STORES } from './store.js';
import { SCHEMA } from './migrate.js';

export const APP_ID = 'ozel-egitim-ogrenme';

export async function exportAll(store, now = Date.now()) {
  const data = {};
  for (const s of Object.keys(STORES)) data[s] = await store.all(s);
  data.kv = data.kv.filter(r => r.key !== 'bulut'); // hesapla eşitlemenin iç durumu; başka cihaza taşınmaz
  return { app: APP_ID, schema: SCHEMA, exportedAt: new Date(now).toISOString(), data };
}

const isObj = r => !!r && typeof r === 'object' && !Array.isArray(r);
// Kaydın uygulamayı bozmayacak kadar sağlam olması için gereken alanlar
const SOUND = {
  kv: r => typeof r.key === 'string',
  cards: r => typeof r.id === 'string' && (r.due === undefined || Number.isFinite(r.due)),
  topics: r => typeof r.id === 'string' && (r.status === undefined || typeof r.status === 'string'),
  notes: r => typeof r.id === 'string' && typeof r.text === 'string',
  attempts: r => typeof r.q === 'string' && Number.isFinite(r.at),
  logs: r => Number.isFinite(r.at),
};
const NAMES = { kv: 'Ayarlar', cards: 'Kartlar', topics: 'Konular', notes: 'Notlar', attempts: 'Soru denemeleri', logs: 'Tekrar kayıtları' };

export function validate(obj) {
  const errors = [];
  if (!isObj(obj)) return { ok: false, errors: ['Bu metin bir yedek değil.'], counts: {} };
  if (obj.app !== APP_ID) errors.push('Bu dosya bu uygulamanın yedeği değil.');
  if (typeof obj.schema !== 'number') errors.push('Yedek sürümü belirtilmemiş.');
  else if (obj.schema > SCHEMA) errors.push('Yedek, uygulamanın daha yeni bir sürümünden. Önce uygulamayı güncelle.');
  const counts = {};
  let skipped = 0;
  const d = isObj(obj.data) ? obj.data : {};
  if (obj.app === APP_ID && !Object.keys(STORES).some(s => Array.isArray(d[s]) && d[s].length)) errors.push('Yedeğin içi boş; geri yüklenecek kayıt yok.');
  for (const s of Object.keys(STORES)) {
    if (d[s] === undefined) { counts[s] = 0; continue; }
    if (!Array.isArray(d[s])) { errors.push(`"${NAMES[s]}" bölümü bozuk.`); continue; }
    counts[s] = d[s].length;
    const bad = d[s].filter(r => !isObj(r) || !SOUND[s](r)).length;
    // Tek tük bozuk kayıt yedeğin tamamını çöpe attırmaz: atlanır ve önizlemede söylenir. Bölümün hepsi bozuksa yükleme reddedilir.
    if (bad && bad === d[s].length) errors.push(`"${NAMES[s]}" bölümü okunamıyor.`);
    else { skipped += bad; counts[s] -= bad; }
  }
  return { ok: !errors.length, errors, counts, skipped, exportedAt: obj.exportedAt };
}

const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];
/** Liste tutan kayıtlar birleştirilir; öbür kayıtlarda cihazdaki geçerli kalır. */
function mergeKV(cur, r) {
  switch (r.key) {
    case 'wrongList': case 'caseDone': case 'oncelik': return { ...cur, ids: union(cur.ids, r.ids) };
    case 'misList': return { ...cur, ids: union(cur.ids, r.ids), at: { ...(r.at || {}), ...(cur.at || {}) } };
    case 'qdue': return { ...cur, map: { ...(r.map || {}), ...(cur.map || {}) } };
    case 'checklists': case 'first30': case 'telefon': case 'yol': return { ...cur, v: { ...(r.v || {}), ...(cur.v || {}) } };
    case 'hatalar': case 'osym': {
      const seen = new Set((cur.list || []).map(x => x.id));
      return { ...cur, list: [...(cur.list || []), ...(r.list || []).filter(x => !seen.has(x.id))].sort((a, b) => a.at - b.at) };
    }
    case 'examHistory': {
      const seen = new Set((cur.list || []).map(x => x.at));
      return { ...cur, list: [...(cur.list || []), ...(r.list || []).filter(x => !seen.has(x.at))].sort((a, b) => a.at - b.at).slice(-100) };
    }
    case 'settings': {
      const ids = new Set((cur.customCourses || []).map(c => c.id));
      return { ...cur, customCourses: [...(cur.customCourses || []), ...(r.customCourses || []).filter(c => !ids.has(c.id))] };
    }
    default: return null;
  }
}

/** mode: 'replace' (hepsini değiştir, tek işlemde) | 'merge' (var olanı koru, eksikleri ekle) */
export async function importAll(store, obj, mode = 'replace') {
  const v = validate(obj);
  if (!v.ok) throw new Error(v.errors.join(' '));
  const data = {};
  for (const s of Object.keys(STORES)) data[s] = (obj.data[s] || []).filter(r => isObj(r) && SOUND[s](r) && !(s === 'kv' && r.key === 'bulut'));
  if (mode === 'replace') { await store.replaceAll(data); return v.counts; }
  for (const s of Object.keys(STORES)) {
    const rows = data[s];
    if (STORES[s]) {
      const have = new Map((await store.all(s)).map(r => [r[STORES[s]], r]));
      const add = [];
      for (const r of rows) {
        const cur = have.get(r[STORES[s]]);
        if (!cur) add.push(r);
        else if (s === 'kv') { const m = mergeKV(cur, r); if (m) add.push(m); }
      }
      await store.putMany(s, add);
    } else {
      const k = r => JSON.stringify(Object.entries(r).filter(([n]) => n !== 'id').sort(([a], [b]) => (a < b ? -1 : 1)));
      const seen = new Set((await store.all(s)).map(k));
      await store.putMany(s, rows.filter(r => !seen.has(k(r))).map(({ id, ...rest }) => rest));
    }
  }
  return v.counts;
}

// ---- cihazdaki güvenlik kopyası: ayrı bir veritabanında durur, asıl kayıtlara dokunmaz
const gdb = () => new Promise((ok, no) => { const r = indexedDB.open('ozel-egitim-guvenlik', 1); r.onupgradeneeded = () => r.result.createObjectStore('y', { keyPath: 'ad' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const gis = async (tur, f) => { const d = await gdb(); try { return await new Promise((ok, no) => { const t = d.transaction('y', tur), q = f(t.objectStore('y')); t.oncomplete = () => ok(q?.result); t.onabort = t.onerror = () => no(t.error); }); } finally { d.close(); } };
export async function guvenlikAl(store, ad) { const y = await exportAll(store); await gis('readwrite', s => s.put({ ad, at: Date.now(), y })); }
export async function guvenlikListe() { try { return (await gis('readonly', s => s.getAll())).sort((a, b) => b.at - a.at); } catch { return []; } }
