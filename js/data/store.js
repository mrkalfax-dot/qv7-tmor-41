// Veri erişimi: IndexedDB; açılamazsa bellek (uyarıyla). Arayüz her iki yolda aynı.
export const STORES = { kv: 'key', cards: 'id', logs: null, attempts: null, notes: 'id', topics: 'id' };
const DB_NAME = 'ozel-egitim-ogrenme';
const DB_VERSION = 1;

export function memoryStore() {
  const data = Object.fromEntries(Object.keys(STORES).map(k => [k, new Map()]));
  const seq = {};
  const key = (s, v) => {
    if (STORES[s]) return v[STORES[s]];
    if (v.id !== undefined) { if (typeof v.id === 'number') seq[s] = Math.max(seq[s] || 0, v.id); return v.id; }
    return (seq[s] = (seq[s] || 0) + 1);
  };
  const clone = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
  return {
    kind: 'memory',
    async get(s, k) { return clone(data[s].get(k)); },
    async put(s, v) { const k = key(s, v); if (!STORES[s]) v = { ...v, id: k }; data[s].set(k, clone(v)); return k; },
    async del(s, k) { data[s].delete(k); },
    async all(s) { return [...data[s].values()].map(clone); },
    async clear(s) { data[s].clear(); },
    async putMany(s, arr) { for (const v of arr) await this.put(s, v); },
    async replaceAll(d) { for (const s of Object.keys(STORES)) { data[s].clear(); for (const v of d[s] || []) await this.put(s, v); } },
  };
}

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const [s, kp] of Object.entries(STORES)) {
        if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, kp ? { keyPath: kp } : { keyPath: 'id', autoIncrement: true });
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('Veritabanı başka sekmede açık'));
  });
}

export async function idbStore() {
  if (typeof indexedDB === 'undefined') throw new Error('IndexedDB yok');
  let db = null;
  const connect = async () => {
    db = await openDB();
    db.onversionchange = () => { db && db.close(); db = null; };
    db.onclose = () => { db = null; }; // iPhone, arka planda kalan sayfanın bağlantısını kapatabiliyor
  };
  await connect();
  // Yazma, işlem diske tamamlanınca biter; istek başarılı olup işlem iptal edilirse hata döner.
  const once = (stores, mode, fn) => new Promise((res, rej) => {
    const t = db.transaction(stores, mode);
    let out;
    t.oncomplete = () => res(out);
    t.onabort = () => rej(t.error || new Error('Kayıt işlemi iptal edildi'));
    try { const r = fn(t); if (r) r.onsuccess = () => { out = r.result; }; }
    catch (e) { rej(e); try { t.abort(); } catch { /* işlem zaten bitmiş */ } }
  });
  const run = async (stores, mode, fn) => {
    if (!db) await connect();
    try { return await once(stores, mode, fn); }
    catch (e) {
      if (!e || (e.name !== 'InvalidStateError' && !/connection/i.test(e.message || ''))) throw e;
      await connect(); // bağlantı kopmuş: bir kez yeniden bağlan
      return once(stores, mode, fn);
    }
  };
  const os = (t, s) => t.objectStore(s);
  return {
    kind: 'idb',
    get: (s, k) => run(s, 'readonly', t => os(t, s).get(k)),
    put: (s, v) => run(s, 'readwrite', t => os(t, s).put(v)),
    del: (s, k) => run(s, 'readwrite', t => os(t, s).delete(k)),
    all: s => run(s, 'readonly', t => os(t, s).getAll()),
    clear: s => run(s, 'readwrite', t => os(t, s).clear()),
    putMany: (s, arr) => run(s, 'readwrite', t => { for (const v of arr) os(t, s).put(v); }),
    /** Bütün bölümleri tek işlemde değiştirir: yarıda hata olursa eski veri olduğu gibi kalır. */
    replaceAll: d => run(Object.keys(STORES), 'readwrite', t => { for (const s of Object.keys(STORES)) { os(t, s).clear(); for (const v of d[s] || []) os(t, s).put(v); } }),
  };
}

export async function openStore() {
  try { return await idbStore(); } catch (e) { const m = memoryStore(); m.error = String(e && e.message || e); return m; }
}
