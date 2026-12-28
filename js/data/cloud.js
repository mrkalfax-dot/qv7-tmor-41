// İlerlemenin kullanıcının kendi uygulama hesabında da saklanması.
// Cihazdaki kayıt her zaman asıl çalışma kopyasıdır: hesaba ulaşılamazsa uygulama aynen çalışır, ulaşılınca birleştirilir.
// Hesaptaki belgeler data/users/<kullanıcı>/ altındadır; yalnız kullanıcının kendisi okuyabilir.
import { ctx, DEFAULTS, loadState, applyCourseFilter } from '../ctx.js';
import { canon, hash, slot, joinCard, joinTopic, joinNote, stampEls, mergeEls, attKey, logKey, slice } from '../engine/merge.js';

export const cloud = { phase: 'yok', at: 0, note: '' }; // yok | bekle | tamam | hata | dolu | diger
let hooks = { status() { }, changed() { } };
let db = null, col = null, uid = '', sh = null, logs = null, logSet = null;
let running = null, again = false, timer = 0, wait = 0, lastFull = 0, dead = false, unsub = null, leader = false;
const DEV = Math.random().toString(36).slice(2, 10);
const LIMIT = 200000; // belge sınırı 256 KB
const enc = new TextEncoder();
const set = (phase, note = '') => { cloud.phase = phase; cloud.note = note; if (phase === 'tamam') cloud.at = Date.now(); hooks.status(); };
/** Kayıtlar hesapta da duruyor mu (son eşitleme başarılı) */
export const cloudOK = () => cloud.phase === 'tamam';

// ---- öğe öğe birleştirilen kayıtlar
const LOOK = ['theme', 'font', 'fontScale', 'lineHeight', 'letterSpacing', 'contrast', 'reduceMotion', 'gorunum']; // ekrana göre değişir; cihazda kalır
const obj = (ids, v = 1) => Object.fromEntries((ids || []).map(i => [i, v]));
const kvMap = (key, field) => ({
  key, async load() { return { ...((await ctx.store.get('kv', key)) || {})[field] }; },
  async apply(ch) { const r = (await ctx.store.get('kv', key)) || { key }; const m = { ...r[field] }; for (const [k, v] of ch) if (v === undefined) delete m[k]; else m[k] = v; await ctx.store.put('kv', { ...r, key, [field]: m }); },
});
const kvIds = key => ({
  key, async load() { return obj(((await ctx.store.get('kv', key)) || {}).ids); },
  async apply(ch) { const r = (await ctx.store.get('kv', key)) || { key }; const s = new Set(r.ids || []); for (const [k, v] of ch) if (v === undefined) s.delete(k); else s.add(k); await ctx.store.put('kv', { ...r, key, ids: [...s] }); },
});
const kvList = (key, id) => ({
  key, async load() { return Object.fromEntries((((await ctx.store.get('kv', key)) || {}).list || []).map(x => [String(x[id]), x])); },
  async apply(ch) { const r = (await ctx.store.get('kv', key)) || { key }; const m = new Map((r.list || []).map(x => [String(x[id]), x])); for (const [k, v] of ch) if (v === undefined) m.delete(k); else m.set(k, v); await ctx.store.put('kv', { ...r, key, list: [...m.values()].sort((a, b) => (a.at || 0) - (b.at || 0)) }); },
});
const WHOLE = ['surprise', 'placement', 'lastPlan', 'selector', 'hafta'];
const G = {
  ayar: {
    load() {
      const o = {};
      for (const [k, v] of Object.entries(ctx.settings)) {
        if (k === 'key' || LOOK.includes(k)) continue;
        if (k === 'hidden' || k === 'deleted') for (const id of v || []) o[k + '/' + id] = 1;
        else if (k === 'semOverride') for (const [id, s] of Object.entries(v || {})) o['sem/' + id] = s;
        else if (k === 'customCourses') for (const c of v || []) o['cc/' + c.id] = c;
        else o[k] = v ?? null;
      }
      return o;
    },
    skip: (k, v) => k in DEFAULTS && canon(DEFAULTS[k]) === canon(v),
    async apply(ch) {
      const s = ctx.settings;
      const list = (k, id, on) => { const x = new Set(s[k] || []); if (on) x.add(id); else x.delete(id); s[k] = [...x]; };
      for (const [k, v] of ch) {
        const i = k.indexOf('/'), h = i > 0 ? k.slice(0, i) : '', id = k.slice(i + 1);
        if (h === 'hidden' || h === 'deleted') list(h, id, v !== undefined);
        else if (h === 'sem') { s.semOverride = { ...s.semOverride }; if (v === undefined) delete s.semOverride[id]; else s.semOverride[id] = v; }
        else if (h === 'cc') { s.customCourses = (s.customCourses || []).filter(c => c.id !== id); if (v !== undefined) s.customCourses.push(v); }
        else s[k] = v === undefined ? DEFAULTS[k] : v;
      }
      await ctx.store.put('kv', { ...s, key: 'settings' });
      applyCourseFilter();
    },
  },
  yanlis: { load: () => obj(ctx.wrongList), async apply(ch) { const s = new Set(ctx.wrongList); for (const [k, v] of ch) if (v === undefined) s.delete(k); else s.add(k); ctx.wrongList = [...s]; await ctx.store.put('kv', { key: 'wrongList', ids: ctx.wrongList }); } },
  yanilgi: {
    load: () => Object.fromEntries(ctx.misList.map(q => [q, ctx.misAt[q] || 0])),
    async apply(ch) { const s = new Set(ctx.misList); for (const [k, v] of ch) if (v === undefined) { s.delete(k); delete ctx.misAt[k]; } else { s.add(k); ctx.misAt[k] = v; } ctx.misList = [...s]; await ctx.store.put('kv', { key: 'misList', ids: ctx.misList, at: ctx.misAt }); },
  },
  ...Object.fromEntries([0, 1, 2, 3].map(n => ['takvim' + n, {
    load: () => Object.fromEntries(Object.entries(ctx.qdue).filter(([q]) => slot(q, 4) === n)),
    async apply(ch) { for (const [k, v] of ch) if (v === undefined) delete ctx.qdue[k]; else ctx.qdue[k] = v; await ctx.store.put('kv', { key: 'qdue', map: ctx.qdue }); },
  }])),
  vaka: kvIds('caseDone'), liste: kvMap('checklists', 'v'), ilk30: kvMap('first30', 'v'), telefon: kvMap('telefon', 'v'), yol: kvMap('yol', 'v'),
  hatalar: kvList('hatalar', 'id'), osym: kvList('osym', 'id'), oncelik: kvIds('oncelik'),
  tek: {
    async load() { const o = {}; for (const k of WHOLE) { const r = await ctx.store.get('kv', k); if (r) o[k] = r; } return o; },
    async apply(ch) { for (const [k, v] of ch) if (WHOLE.includes(k) && v) await ctx.store.put('kv', { ...v, key: k }); },
  },
};
const CARDS = 16, TOPICS = 4, NOTES = 16;

// ---- son bilinen durum (cihazda, kv "bulut"): yedeğe girmez
const fresh = ep => ({ key: 'bulut', uid, ep, e: {}, n: {}, notes: null, nd: {}, look: null, got: false });
async function saveShadow() { if (leader && (!ctx.storageWarning || ctx.store.kind === 'memory')) await ctx.store.put('kv', sh); }
const activity = () => { let t = 1; for (const a of ctx.attempts) if (a.at > t) t = a.at; for (const c of Object.values(ctx.cards)) if (c.last > t) t = c.last; return Math.min(t, Date.now()); };

/** Öğe grubunun cihazdaki hâlini damgalara işler */
async function stamp(g) {
  const cur0 = G[g].load(), cur = cur0 && cur0.then ? await cur0 : cur0;
  sh.e[g] = sh.e[g] || {};
  stampEls(sh.e[g], cur, sh.got ? Date.now() : sh.base, G[g].skip);
}
function stampNotes() {
  const now = Date.now();
  for (const id of sh.notes || []) if (!ctx.notes[id] && !sh.nd[id]) sh.nd[id] = now;
  for (const n of Object.values(ctx.notes)) if (sh.nd[n.id] && n.at > sh.nd[n.id]) delete sh.nd[n.id];
  sh.notes = Object.keys(ctx.notes);
}
async function loadLogs() { if (!logs) { logs = await ctx.store.all('logs'); logSet = new Set(logs.map(logKey)); } }

/** Cihazdaki kayıtlardan belge içeriği: {belge kimliği: içerik} */
async function local() {
  const out = {};
  for (const g of Object.keys(G)) { await stamp(g); if (Object.keys(sh.e[g]).length) out['e-' + g] = sh.e[g]; }
  const put = (id, k, v) => { (out[id] = out[id] || {})[k] = v; };
  for (const c of Object.values(ctx.cards)) put('c-' + slot(c.id, CARDS), c.id, c);
  for (const t of Object.values(ctx.topicState)) put('t-' + slot(t.id, TOPICS), t.id, t);
  stampNotes();
  for (const n of Object.values(ctx.notes)) put('n-' + slot(n.id, NOTES), n.id, n);
  for (const [id, at] of Object.entries(sh.nd)) put('n-' + slot(id, NOTES), id, { id, at, del: 1 });
  for (const { id, ...a } of ctx.attempts) if (a.at) put('a-' + slice(a.at), attKey(a), a);
  await loadLogs();
  for (const { id, ...l } of logs) if (l.at) put('l-' + slice(l.at), logKey(l), l);
  const h = await ctx.store.get('kv', 'examHistory');
  if (h?.list?.length) out.h = Object.fromEntries(h.list.map(x => [x.at, x]));
  return out;
}

/** Hesaptan gelen belgeyi cihazdaki kayıtlarla birleştirir. Döner: cihazda bir şey değişti mi */
async function absorb(id, data) {
  const kind = id.slice(0, 1), S = ctx.store;
  if (id.startsWith('e-')) {
    const g = id.slice(2); if (!G[g]) return false;
    await stamp(g);
    const ks = mergeEls(sh.e[g], data); if (!ks.length) return false;
    const cur0 = G[g].load(), cur = cur0 && cur0.then ? await cur0 : cur0;
    const ch = ks.map(k => [k, sh.e[g][k].x ? undefined : sh.e[g][k].v]).filter(([k, v]) => v === undefined ? k in cur : canon(cur[k]) !== canon(v) || !(k in cur));
    if (ch.length) await G[g].apply(ch);
    return ch.length > 0;
  }
  if (kind === 'c' || kind === 't') {
    const [store, bag, join] = kind === 'c' ? ['cards', ctx.cards, joinCard] : ['topics', ctx.topicState, joinTopic];
    const w = [];
    for (const [k, r] of Object.entries(data)) { const j = join(bag[k], r); if (!bag[k] || canon(j) !== canon(bag[k])) { bag[k] = j; w.push(j); } }
    if (w.length) await S.putMany(store, w);
    return w.length > 0;
  }
  if (kind === 'n') {
    stampNotes(); let ch = false;
    for (const [k, r] of Object.entries(data)) {
      const cur = ctx.notes[k];
      if (r.del) { if (r.at > (sh.nd[k] || 0) && !(cur && cur.at > r.at)) { sh.nd[k] = r.at; if (cur) { delete ctx.notes[k]; await S.del('notes', k); ch = true; } } }
      else if (!(sh.nd[k] >= r.at)) { const j = joinNote(cur, r); if (!cur || canon(j) !== canon(cur)) { ctx.notes[k] = j; delete sh.nd[k]; await S.put('notes', j); ch = true; } }
    }
    sh.notes = Object.keys(ctx.notes);
    return ch;
  }
  if (kind === 'a') {
    const have = new Set(); for (const a of ctx.attempts) if ('a-' + slice(a.at) === id) have.add(attKey(a));
    const add = Object.entries(data).filter(([k]) => !have.has(k)).map(([, v]) => v);
    if (add.length) { ctx.attempts = [...ctx.attempts, ...add].sort((x, y) => x.at - y.at); await S.putMany('attempts', add); }
    return add.length > 0;
  }
  if (kind === 'l') {
    await loadLogs();
    const add = Object.entries(data).filter(([k]) => !logSet.has(k)).map(([, v]) => v);
    for (const l of add) { logs.push(l); logSet.add(logKey(l)); }
    if (add.length) await S.putMany('logs', add);
    return add.length > 0;
  }
  if (id === 'h') {
    const cur = (await S.get('kv', 'examHistory')) || { key: 'examHistory', list: [] };
    const seen = new Set(cur.list.map(x => String(x.at)));
    const add = Object.entries(data).filter(([k]) => !seen.has(k)).map(([, v]) => v);
    if (add.length) await S.put('kv', { ...cur, list: [...cur.list, ...add].sort((a, b) => a.at - b.at).slice(-100) });
    return add.length > 0;
  }
  return false;
}
/** Belgenin özeti: eklenerek büyüyen belgelerde kayıt sayısı, öbürlerinde içeriğin karması */
const sig = (id, data) => /^[alh]/.test(id) ? Object.keys(data).length : hash(canon(data));

// ---- hesapla konuşma
const nap = ms => new Promise(r => setTimeout(r, ms));
async function call(f) {
  try { return await f(); }
  catch (e) { if (e?.code !== 'unavailable') throw e; await nap(600 + Math.random() * 900); return f(); }
}
const docId = (ep, id) => `e${ep}.${id}`;
const read = snap => { try { const d = snap.data(); return JSON.parse(d.j); } catch { return null; } };
async function epoch() { const s = await call(() => col.doc('bas').get()); return s.exists ? s.data().n || 1 : 1; }
async function pullAll(ep) {
  const out = []; let last = '';
  for (; ;) {
    let q = col.where('ep', '==', ep); if (last) q = q.where('k', '>', last);
    const r = await call(() => q.orderBy('k').limit(40).get());
    for (const d of r.docs) { const v = read(d); if (v) out.push([d.data().k, v]); }
    if (r.docs.length < 40) return out;
    last = r.docs[r.docs.length - 1].data().k;
  }
}
async function take(pairs) { let ch = false; for (const [id, v] of pairs) { if (await absorb(id, v)) ch = true; sh.n[id] = sig(id, v); } return ch; }

async function push(ep) {
  const sent = []; let ch = false, big = false;
  const all = await local();
  for (const id of Object.keys(all)) {
    if (sh.n[id] === sig(id, all[id])) continue;
    const ref = col.doc(docId(ep, id));
    const s = await call(() => ref.get());
    const far = s.exists ? read(s) : null;
    if (far && await absorb(id, far)) ch = true;
    const now = far ? (await local())[id] || all[id] : all[id];
    // Hesapta olup cihazda olmayan (sınırla kesilen) eski kayıtlar da korunur
    const body = far && /^[alh]/.test(id) ? { ...far, ...now } : now;
    const j = JSON.stringify(body);
    if (enc.encode(JSON.stringify(j)).length > LIMIT) { big = true; continue; }
    if (!far || sig(id, far) !== sig(id, body)) { await call(() => ref.set({ k: id, ep, m: Date.now(), d: DEV, j })); sent.push(id); }
    sh.n[id] = sig(id, now);
  }
  if (sent.length) {
    await saveShadow();
    const p = col.doc('nabiz'), old = await call(() => p.get());
    const r = old.exists ? (old.data().r || []) : [];
    await call(() => p.set({ d: DEV, ep, at: Date.now(), r: [...r.filter(x => !sent.includes(x.b)), ...sent.map(b => ({ b, d: DEV, at: Date.now() }))].slice(-80) }));
  }
  return { ch, big };
}

/** Ekran görünümü ayarları cihaza özeldir; yalnız yeni bir cihaz ilk açılışta hesaptakini alır. */
async function look() {
  const pick = s => Object.fromEntries(LOOK.map(k => [k, s[k]])), mine = canon(pick(ctx.settings));
  if (sh.look === mine) return false;
  const ref = col.doc('gorunum');
  if (sh.look === null && mine === canon(pick(DEFAULTS))) {
    const s = await call(() => ref.get()), v = s.exists && read(s);
    sh.look = mine;
    if (v) { Object.assign(ctx.settings, v); await ctx.store.put('kv', { ...ctx.settings, key: 'settings' }); sh.look = canon(pick(ctx.settings)); return true; }
    return false;
  }
  await call(() => ref.set({ k: 'gorunum', m: Date.now(), j: JSON.stringify(pick(ctx.settings)) }));
  sh.look = mine; return false;
}

const stampAll = async () => { for (const g of Object.keys(G)) await stamp(g); };
async function pass(full) {
  if (sh.replaced) { // kullanıcı yedekle değiştirdi: hesapta yeni bir dönem açılır, eski dönem silinmeden durur
    const n = await epoch() + 1;
    await stampAll();
    sh.ep = n; sh.got = true;
    const r = await push(n); // önce kayıtlar, sonra yeni dönemin duyurusu: öbür cihaz yarım kayıt görmesin
    await call(() => col.doc('bas').set({ n, at: Date.now() }));
    await call(() => col.doc('nabiz').set({ d: DEV, ep: n, at: Date.now(), r: [] }));
    delete sh.replaced; sh.look = sh.look || null; lastFull = Date.now(); await saveShadow();
    return r;
  }
  if (!sh.got) await stampAll(); // ilk birleştirme: cihazdaki değerler son çalışma zamanıyla damgalanır
  let ch = false;
  if (full || !sh.got) {
    const n = await epoch();
    if (sh.ep && n > sh.ep) { // başka cihazda "Değiştir" denmiş: buradaki gönderilmemiş çalışma eski döneme yazılır, sonra yenisi alınır
      await push(sh.ep);
      const docs = await pullAll(n);
      const keep = (await ctx.store.all('kv')).filter(r => ['meta', 'activeExam', 'activePlacement', 'migShown'].includes(r.key));
      const s = Object.fromEntries(LOOK.map(k => [k, ctx.settings[k]]));
      await ctx.store.raw.replaceAll({ kv: [...keep, { ...DEFAULTS, ...s, key: 'settings' }] });
      await loadState(); logs = null;
      const lk = sh.look; sh = fresh(n); sh.look = lk; sh.base = 1; await take(docs); sh.got = true; ch = true;
    } else { sh.ep = n; if (await take(await pullAll(n))) ch = true; sh.got = true; }
    lastFull = Date.now();
    await saveShadow();
  }
  if (await look()) ch = true;
  const r = await push(sh.ep);
  await saveShadow();
  return { ch: ch || r.ch, big: r.big };
}

const FINAL = ['revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'invalid_argument', 'transform_error'];
async function run(full) {
  if (held) await held;
  if (!db || dead || !leader) return;
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      const r = await pass(full); wait = 0;
      set(r.big ? 'dolu' : 'tamam', r.big ? 'Bir bölüm hesaba sığmayacak kadar büyük; o bölüm yalnız bu cihazda.' : '');
      if (r.ch) hooks.changed();
    } catch (e) {
      console.error('Hesaba kayıt', e);
      if (e?.code === 'quota_exceeded') set('dolu', 'Hesaptaki saklama alanı doldu; yeni kayıtlar yalnız bu cihazda.');
      else set('hata');
      if (FINAL.includes(e?.code)) dead = true;
      else { wait = Math.min(300000, wait ? wait * 2 : 20000); clearTimeout(timer); timer = setTimeout(() => run(true), wait); }
    } finally { running = null; }
    if (again && !dead && cloudOK()) { again = false; poke(); }
  })();
  return running;
}
/** Bir şey yazıldı: kısa bir aradan sonra hesaba gönder */
export function poke(now = false) {
  if (!leader || dead || wait) return;
  clearTimeout(timer);
  timer = setTimeout(() => run(false), now ? 0 : 4000);
}
export async function syncNow() { if (!leader || !db) return false; dead = false; wait = 0; clearTimeout(timer); if (running) await running; await run(true); return cloudOK(); }
/** Tekrar kaydı eklendi (bellekteki dizine işlenir) */
export function onLocalWrite(s, v) { if (s === 'logs' && logs && v && !Array.isArray(v)) { logs.push(v); logSet.add(logKey(v)); } if (s !== 'kv' || !v || !['bulut', 'activeExam', 'activePlacement'].includes(v.key)) poke(); }
/** Başka sekme yazdı: bellekteki dizin yenilenir */
export function onOtherTab() { logs = null; poke(); }
/** Yedekten yükleme eşitlemeyle üst üste binmez: süren eşitleme biter, yükleme yapılır, sonra yeniden eşitlenir. */
let held = null;
export async function duringImport(fn, replace) {
  let free; held = new Promise(r => { free = r; });
  try {
    while (running) await running;
    await fn();
    logs = null;
    if (replace) {
      const s = sh || (await ctx.store.get('kv', 'bulut')) || {};
      sh = { ...fresh(0), look: s.look ?? null, replaced: true, base: Date.now() };
      await ctx.store.put('kv', sh);
    }
  } finally { held = null; free(); }
  poke(true);
}

async function connect() {
  const c = window.claude; if (!c || typeof c.use !== 'function') { set('yok'); return; }
  set('bekle');
  const [d, u] = await Promise.all([c.use('db'), c.use('user')]);
  const id = d && u ? await u.id() : null;
  if (!id) { set('hata'); dead = true; return; }
  uid = id; col = d.collection('data/users/' + id);
  if (held) await held;
  sh = await ctx.store.get('kv', 'bulut');
  // Hesap değiştiyse ya da cihazdaki kayıtlar silinmişse eski damgalar geçersizdir: silme sanılmaz, baştan birleştirilir
  const empty = !ctx.attempts.length && !Object.keys(ctx.cards).length && !Object.keys(ctx.topicState).length;
  if (!sh || (!sh.replaced && (sh.uid !== id || (empty && Object.keys(sh.n || {}).some(k => /^[act]/.test(k)))))) sh = fresh(0);
  sh.uid = id; if (!sh.got && !sh.replaced) sh.base = activity(); sh.base = sh.base || 1;
  db = d;
  await run(true);
  if (dead) return;
  unsub = col.doc('nabiz').onSnapshot(s => {
    if (!s.exists || s.metadata.fromCache || s.metadata.hasPendingWrites) return;
    const x = s.data(); if (x.d === DEV) return;
    const ids = (x.r || []).filter(r => r.d !== DEV && r.at > lastFull - 60000).map(r => r.b);
    if (x.ep !== sh.ep) { run(true); return; }
    if (ids.length) (async () => {
      if (held) await held;
      if (running) await running;
      try { let ch = false; for (const b of ids) { const g = await call(() => col.doc(docId(sh.ep, b)).get()); const v = g.exists && read(g); if (v && sh.n[b] !== sig(b, v) && await take([[b, v]])) ch = true; } await saveShadow(); if (ch) hooks.changed(); poke(); } catch (e) { console.error(e); }
    })();
  }, () => { unsub = null; });
}

/** Açılışta çağrılır. İki sekme açıksa yalnız biri hesaba yazar; o kapanınca öbürü devralır. */
export function startCloud(h) {
  hooks = { ...hooks, ...h };
  let ready; const first = new Promise(r => { ready = r; });
  const go = async () => { leader = true; try { await connect(); } catch (e) { console.error(e); set('hata'); } ready(); };
  if (!window.claude) { set('yok'); ready(); return first; }
  set('bekle');
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') poke(true); else if (leader && db && !dead && Date.now() - lastFull > 600000) run(true); });
  addEventListener('online', () => { if (leader && db && !dead && wait) { wait = 0; run(true); } });
  if (!navigator.locks?.request) { go(); return first; }
  // Kilidi tutan sekme hesaba yazar. Görünen sekme beş saniye bekler, sonra arkada kalmış olandan bir kez devralır.
  let stolen = false;
  const hold = () => { go(); return new Promise(() => { }); };
  const lost = e => { if (e?.name !== 'AbortError') { if (!leader) go(); return; } leader = false; if (unsub) { unsub(); unsub = null; } db = null; set('diger'); queue(); };
  const queue = () => navigator.locks.request('oeo-bulut', hold).catch(lost);
  const steal = () => { if (leader || stolen || document.visibilityState !== 'visible') return; stolen = true; navigator.locks.request('oeo-bulut', { steal: true }, hold).catch(lost); };
  navigator.locks.request('oeo-bulut', { ifAvailable: true }, l => {
    if (l) return hold();
    set('diger'); ready(); queue(); setTimeout(steal, 5000);
    document.addEventListener('visibilitychange', () => setTimeout(steal, 5000));
    return undefined;
  }).catch(lost);
  return first;
}
