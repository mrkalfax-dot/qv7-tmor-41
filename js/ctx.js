// Uygulamanın ortak durumu ve veri işlemleri (arayüzden bağımsız).
import { openStore } from './data/store.js';
import { migrate, localLegacy } from './data/migrate.js';
import { review as fsrsReview, newCard, currentR, startOfDay, spreadBacklog } from './engine/fsrs.js';
import { nextQuestionDue } from './engine/planner.js';
import { mastery } from './engine/mastery.js';

export const DEFAULTS = {
  key: 'settings', minutes: 15, newPerDay: 15, reviewCap: 150, retention: 0.9, theme: 'system', font: 'sans',
  fontScale: 1, lineHeight: 'normal', letterSpacing: false, contrast: 'normal', reduceMotion: false,
  remindAt: '20:00', remind: false, backupEveryDays: 7, hidden: [], deleted: [], semOverride: {}, customCourses: [], track: '',
  oabtWeights: null, onboarded: false, examDate: null,
};

export const ctx = {
  store: null, index: null, settings: { ...DEFAULTS }, courses: {}, topicMeta: {}, cache: {}, qIndex: {}, cardIndex: {},
  cards: {}, topicState: {}, attempts: [], notes: {}, wrongList: [], misList: [], misAt: {}, qdue: {}, field: null, exams: null, migration: null,
  storageWarning: '', onStorageError: null, onWrite: null,
};

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} yüklenemedi (${r.status})`);
  return r.json();
}

/**
 * Yazma hatası akışı durdurmaz: ilerleme bellekte sürer, kullanıcı uyarılır.
 * İçe aktarma gibi "ya hep ya hiç" işler ham katmanı (raw) kullanır; hata orada çağırana döner.
 */
function guarded(raw) {
  const soft = f => async (...a) => {
    try { const r = await f(...a); ctx.onWrite?.(a[0], a[1]); return r; }
    catch (e) {
      console.error('Kayıt hatası', e);
      ctx.storageWarning = 'Son çalışmaların cihaza kaydedilemiyor; depolama dolmuş ya da tarayıcı izin vermiyor olabilir. Sayfayı kapatmadan Ayarlar > Yedekleme bölümünden yedek al.';
      ctx.onStorageError?.(ctx.storageWarning);
      return undefined;
    }
  };
  return { ...raw, raw, put: soft((s, v) => raw.put(s, v)), del: soft((s, k) => raw.del(s, k)), putMany: soft((s, a) => raw.putMany(s, a)) };
}

export async function boot() {
  ctx.store = guarded(await openStore());
  if (ctx.store.kind === 'memory') ctx.storageWarning = 'Bu tarayıcı cihaza kayıt yapmaya izin vermiyor. Çalışabilirsin ama ilerlemen sekme kapanınca kaybolur; çıkmadan önce Ayarlar > Yedekleme ile yedek al.';
  ctx.migration = await migrate(ctx.store, localLegacy());
  ctx.index = await getJSON('content/index.json');
  for (const [tid, m] of Object.entries(ctx.index.topics)) for (const k of m.cards) ctx.cardIndex[k] = tid;
  await loadState();
  await restorePendingNote();
}

/** Kayıtlı durumu depodan belleğe alır: açılışta, yedek yüklenince ve başka sekme yazınca. */
export async function loadState() {
  const s = await ctx.store.get('kv', 'settings');
  ctx.settings = { ...DEFAULTS, ...(s || {}) };
  applyCourseFilter();
  const byId = rows => Object.fromEntries(rows.map(r => [r.id, r]));
  ctx.cards = byId(await ctx.store.all('cards'));
  ctx.topicState = byId(await ctx.store.all('topics'));
  ctx.attempts = await ctx.store.all('attempts');
  ctx.notes = byId(await ctx.store.all('notes'));
  ctx.wrongList = ((await ctx.store.get('kv', 'wrongList')) || {}).ids || [];
  const ml = (await ctx.store.get('kv', 'misList')) || {};
  ctx.misList = ml.ids || [];
  ctx.misAt = ml.at || {};
  ctx.qdue = ((await ctx.store.get('kv', 'qdue')) || {}).map || {};
}

/** Silinen dersleri (ayar: deleted) her yerden çıkarır. Kayıtlar silinmez; ders geri getirilince ilerleme yerinde durur. */
export function applyCourseFilter() {
  const del = new Set(ctx.settings?.deleted || []);
  ctx.courses = {};
  for (const c of ctx.index.courses) if (!del.has(c.id)) ctx.courses[c.id] = c;
  ctx.topicMeta = {};
  for (const [k, m] of Object.entries(ctx.index.topics)) if (!del.has(m.c)) ctx.topicMeta[k] = m;
  for (const m of Object.values(ctx.index.topics)) { if (!m.prereqAll) m.prereqAll = m.prereq || []; m.prereq = m.prereqAll.filter(t => ctx.topicMeta[t]); }
  for (const id of del) delete ctx.cache[id];
  if (ctx.settings) applyCustomCourses();
}

function applyCustomCourses() {
  for (const cc of ctx.settings.customCourses || []) {
    if (!ctx.courses[cc.id]) ctx.courses[cc.id] = { ...cc, units: [], related: [], nt: 0, nq: 0, nk: 0, kind: 'ozel', tag: cc.tag || 'AE' };
  }
}

export async function saveSettings(patch) {
  Object.assign(ctx.settings, patch);
  await ctx.store.put('kv', { ...ctx.settings, key: 'settings' });
  if ('deleted' in patch || 'customCourses' in patch) applyCourseFilter(); else applyCustomCourses();
}
/** Seçilen uzmanlık yolunun konuları: yol derslerinin kendi konuları, sonra başka derslerdeki ilgili konular. */
export function trackTopics() {
  const tk = ctx.settings.track; if (!tk) return [];
  const cs = Object.values(ctx.courses).filter(c => c.track === tk && !isHidden(c.id));
  return [...new Set([...cs.flatMap(c => c.units.flatMap(u => u.topics)), ...cs.flatMap(c => c.related)])].filter(t => ctx.topicMeta[t] && !isHidden(ctx.topicMeta[t].c));
}
export async function getKV(key, def) { return (await ctx.store.get('kv', key)) || def; }
export async function putKV(key, val) { await ctx.store.put('kv', { ...val, key }); }
export async function delKV(key) { await ctx.store.del('kv', key); }

export function courseSem(c) { return ctx.settings.semOverride?.[c.id] ?? c.sem; }
export function isHidden(cid) { return (ctx.settings.hidden || []).includes(cid); }

export async function loadCourse(cid) {
  if (ctx.cache[cid]) return ctx.cache[cid];
  const c = ctx.courses[cid];
  if (!c || !c.nt) return (ctx.cache[cid] = { id: cid, topics: [], questions: [] });
  const data = await getJSON(`content/courses/${cid}.json`);
  data.topicById = {};
  for (const t of data.topics) data.topicById[t.id] = t;
  for (const q of data.questions) ctx.qIndex[q.id] = q;
  ctx.cache[cid] = data;
  return data;
}
export async function loadTopic(tid) {
  const m = ctx.topicMeta[tid]; if (!m) return null;
  const c = await loadCourse(m.c);
  return c.topicById[tid];
}
export async function loadAllCourses(onProgress) {
  const ids = Object.values(ctx.courses).filter(c => c.nt).map(c => c.id);
  let done = 0;
  await Promise.all(ids.map(id => loadCourse(id).then(() => onProgress && onProgress(++done, ids.length))));
}
export async function getQuestion(qid) {
  if (ctx.qIndex[qid]) return ctx.qIndex[qid];
  const m = /^q-(\d+)-(\d+)-/.exec(qid); if (!m) return null;
  await loadTopic(`t${m[1]}-${m[2]}`);
  return ctx.qIndex[qid] || null;
}
export async function getCard(kid) {
  const tid = ctx.cardIndex[kid]; if (!tid) return null;
  const t = await loadTopic(tid);
  return t && t.cards.find(c => c.id === kid);
}
export function topicTitle(tid) { return ctx.topicMeta[tid]?.t || tid; }

// ---- konu durumu
export function tstate(tid) { return ctx.topicState[tid] || { id: tid, status: 'new' }; }
export async function setTopicState(tid, patch) {
  const t = { ...tstate(tid), ...patch, id: tid, updated: Date.now() };
  ctx.topicState[tid] = t; await ctx.store.put('topics', t); return t;
}
/** Konu açıldığında kartlarını tekrar sistemine al */
export async function introduceCards(tid, startGrade = null) {
  const m = ctx.topicMeta[tid]; if (!m) return 0;
  let n = 0;
  for (const k of m.cards) {
    if (ctx.cards[k]) continue;
    let c = newCard(k);
    if (startGrade) c = fsrsReview(c, startGrade, Date.now(), opts()).card;
    // İlk geri getirme ertesi gün: konuyu okuduktan dakikalar sonra notlamak aralığı şişirir.
    else c.due = startOfDay(Date.now()) + DAY;
    c.added = Date.now();
    ctx.cards[k] = c; await ctx.store.put('cards', c); n++;
  }
  return n;
}
const DAY = 86400000;
/** Kart aralığı sınav gününü aşmasın: sınav tarihi girildiyse en uzun aralık sınava 3 gün kalana kadar. */
export function daysToExam(now = Date.now()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ctx.settings.examDate || ''); if (!m) return null;
  // Takvim günü farkı, cihazın kendi saatine göre (tarih metni doğrudan ayrıştırılırsa UTC sayılır ve gece yarısı kayar)
  const t = new Date(now);
  return Math.round((new Date(+m[1], +m[2] - 1, +m[3]) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / DAY);
}
/** Kart notlanırken de düğmelerdeki önizlemede de aynı ayarlar kullanılır. */
export const opts = () => {
  const left = daysToExam();
  return { retention: ctx.settings.retention, ...(left != null && left > 4 ? { maxDays: Math.min(365, left - 3) } : {}) };
};
export async function gradeCard(kid, g) {
  const cur = ctx.cards[kid] || newCard(kid);
  const { card, log } = fsrsReview(cur, g, Date.now(), opts());
  ctx.cards[kid] = card; await ctx.store.put('cards', card); await ctx.store.put('logs', log);
  return card;
}
/** Konu silinmemiş ve gizlenmemiş bir derste mi */
const topicOn = tid => { const m = ctx.topicMeta[tid]; return !!m && !isHidden(m.c); };
export function dueCards(now = Date.now()) {
  return Object.values(ctx.cards).filter(c => (c.due || 0) <= now && topicOn(ctx.cardIndex[c.id]));
}
/** Bugün notlanan kart sayısı (konu bitirince ya da seviye belirlemede eklenenler sayılmaz) */
export function reviewedToday(now = Date.now()) {
  const d0 = startOfDay(now);
  return Object.values(ctx.cards).filter(c => c.last >= d0 && !(c.reps === 1 && c.added && Math.abs(c.last - c.added) < 2000)).length;
}
/** Günlük tekrar sınırından bugüne kalan yer */
export const reviewRoom = (now = Date.now()) => Math.max(0, ctx.settings.reviewCap - reviewedToday(now));
export const todaysCards = (all = false, now = Date.now()) => spreadBacklog(dueCards(now), all ? ctx.settings.reviewCap : reviewRoom(now), now);

// ---- denemeler
/** Soruya bağlı kart (soru kökünden türetilen kart): k-<soru kimliği> */
export function cardForQuestion(qid) {
  const k = 'k-' + String(qid).slice(2);
  return ctx.cardIndex[k] ? k : null;
}
export async function recordAttempt(q, res, conf, ms, mode, extra = {}) {
  const now = Date.now();
  const a = { q: q.id, topic: q.topic, course: q.course, correct: !!res.correct, partial: res.partial, conf, ms, bloom: q.bloom, mode, at: now, answer: res.answer, ...extra };
  if (res.skip) a.skip = true;
  ctx.attempts.push(a); await ctx.store.put('attempts', a);
  if (a.skip) return a; // boş bırakılan soru: kanıt değil, listelere dokunmaz
  // yanlışlarım
  if (!a.correct && !ctx.wrongList.includes(q.id)) ctx.wrongList.push(q.id);
  if (a.correct && mode === 'yanlis') ctx.wrongList = ctx.wrongList.filter(x => x !== q.id);
  await putKV('wrongList', { ids: ctx.wrongList });
  // yanlış inanış: emin + yanlış listeye girer; soru doğru yanıtlanınca çıkar
  // (aynı gün yalnız "Eminim" ile; ertesi günden itibaren eminlikten bağımsız: geri getirme başarılı)
  if (!a.correct && conf === 'sure') {
    if (!ctx.misList.includes(q.id)) ctx.misList.push(q.id);
    ctx.misAt[q.id] = now;
  } else if (a.correct && ctx.misList.includes(q.id)) {
    const since = ctx.misAt[q.id] || 0;
    if (conf === 'sure' || startOfDay(since) < startOfDay(now)) { ctx.misList = ctx.misList.filter(x => x !== q.id); delete ctx.misAt[q.id]; }
  }
  await putKV('misList', { ids: ctx.misList, at: ctx.misAt });
  if (mode === 'seviye') return a; // seviye belirleme: takvime dokunma
  // soru takvimi: yanlış ya da emin olmadan doğru -> yarın yeniden; takvimdeki soru emin ve doğru -> aralık büyür
  // seviye belirlemede "biliyor" sayılıp yoklanmayan konu: yoklama sorusu yanlışsa konu normal sırasına döner
  const ts = ctx.topicState[q.topic];
  if (!a.correct && ts && ts.placement === 'biliyor' && ts.status === 'new') await setTopicState(q.topic, { placement: 'yoklama-yanlis' });
  const nd = nextQuestionDue(ctx.qdue[q.id], a.correct, conf, startOfDay(now));
  if (nd) ctx.qdue[q.id] = nd; else delete ctx.qdue[q.id];
  await putKV('qdue', { map: ctx.qdue });
  // bağlı kart: yanlışsa kart "unuttum" sayılır; doğru ama emin değilse kart en geç yarın sorulur
  const k = cardForQuestion(q.id);
  const card = k && ctx.cards[k];
  if (card) {
    if (!a.correct) {
      const { card: nc, log } = fsrsReview(card, 1, now, opts());
      ctx.cards[k] = nc; await ctx.store.put('cards', nc); await ctx.store.put('logs', { ...log, src: 'soru' });
    } else if (conf !== 'sure') {
      const tomorrow = startOfDay(now) + DAY;
      if ((card.due || 0) > tomorrow) { const nc = { ...card, due: tomorrow }; ctx.cards[k] = nc; await ctx.store.put('cards', nc); }
    }
  }
  return a;
}

/** Soruları takvime ekle: [{q, day}] -> q, bugünden day gün sonra sorulur (var olan kayıt korunur). */
export async function scheduleQuestions(list, now = Date.now()) {
  for (const { q, day } of list) if (!ctx.qdue[q]) ctx.qdue[q] = { due: startOfDay(now) + day * DAY, n: 0, probe: true };
  await putKV('qdue', { map: ctx.qdue });
}
/** ÖSYM sorularında yanlış çıkan konular: açılmamışsa yeni konu sırasında öne geçer, açılmışsa yarından başlayarak iki sorusu sorulur. */
export async function prioritize(topics) {
  const ts = [...new Set(topics)].filter(t => ctx.topicMeta[t]); if (!ts.length) return 0;
  const cur = (await getKV('oncelik', { ids: [] })).ids || [];
  await putKV('oncelik', { ids: [...new Set([...ts, ...cur])].slice(0, 60) });
  const list = []; let day = 1;
  for (const t of ts) {
    if (tstate(t).status === 'new') continue;
    const c = await loadCourse(ctx.topicMeta[t].c);
    const qs = c.questions.filter(q => q.topic === t && !['match', 'order'].includes(q.t)).slice(0, 2);
    for (const q of qs) list.push({ q: q.id, day: Math.min(7, day++) });
  }
  if (list.length) await scheduleQuestions(list);
  return ts.length;
}

/** Vadesi gelen sorular (en eski vade önce). Gizli derslerin soruları çıkarılır. */
export function dueQuestions(now = Date.now()) {
  return Object.entries(ctx.qdue).filter(([qid, e]) => e.due <= now && !ctx.misList.includes(qid) && topicOn(topicOfQ(qid)))
    .sort((a, b) => a[1].due - b[1].due).map(([qid]) => qid);
}
/** Listelerdeki sorulardan dersi silinmemiş olanlar (ekrandaki sayılar ve sınavlar için) */
export const liveQs = ids => ids.filter(q => ctx.topicMeta[topicOfQ(q)]);
function topicOfQ(qid) { const m = /^q-(\d+)-(\d+)-/.exec(qid); return m ? `t${m[1]}-${m[2]}` : null; }

/**
 * Yanlış inanış soruları, öncelik sırasıyla: en çok "emin + yanlış" olan, sonra en yeni.
 * Bugün zaten doğru yanıtlanmış olanlar çıkarılır (aynı gün yeniden sorulmaz).
 */
export function misQuestions(now = Date.now()) {
  const today0 = startOfDay(now);
  const count = {}, lastOk = {};
  for (const a of ctx.attempts) {
    if (!a.correct && a.conf === 'sure') count[a.q] = (count[a.q] || 0) + 1;
    if (a.correct) lastOk[a.q] = Math.max(lastOk[a.q] || 0, a.at);
  }
  return ctx.misList.filter(q => topicOn(topicOfQ(q)) && !(lastOk[q] >= today0) && !((ctx.misAt[q] || 0) >= today0))
    .sort((a, b) => (count[b] || 0) - (count[a] || 0) || (ctx.misAt[b] || 0) - (ctx.misAt[a] || 0));
}

/** Plan için ek girdiler (Bugün ekranı planToday'e geçirir). */
export function planExtras(now = Date.now()) {
  return { reask: misQuestions(now), dueQuestions: dueQuestions(now) };
}

// Denemeler konuya göre dizinlenir: ders ve gelişim ekranları her konu için bütün geçmişi yeniden taramaz.
let attIdx = { src: null, n: 0, map: new Map() };
function attemptsOf(tid) {
  if (attIdx.src !== ctx.attempts || attIdx.n > ctx.attempts.length) attIdx = { src: ctx.attempts, n: 0, map: new Map() };
  for (; attIdx.n < ctx.attempts.length; attIdx.n++) { const a = ctx.attempts[attIdx.n]; const l = attIdx.map.get(a.topic); if (l) l.push(a); else attIdx.map.set(a.topic, [a]); }
  return attIdx.map.get(tid) || [];
}

export function topicMastery(tid, now = Date.now()) {
  const atts = attemptsOf(tid);
  const cards = (ctx.topicMeta[tid]?.cards || []).map(k => ctx.cards[k]).filter(Boolean);
  return mastery(atts, cards, now);
}
export function courseMastery(cid) {
  const c = ctx.courses[cid]; if (!c) return 0;
  const ts = c.units.flatMap(u => u.topics); if (!ts.length) return null;
  return Math.round(ts.reduce((s, t) => s + topicMastery(t).score, 0) / ts.length);
}
export function misTopics() {
  const out = [];
  for (const qid of [...misQuestions(), ...ctx.misList]) { const t = topicOfQ(qid); if (t && topicOn(t) && !out.includes(t)) out.push(t); }
  return out;
}
export function forgettingSoon(now = Date.now(), n = 8) {
  return Object.values(ctx.cards).filter(c => c.state === 'review' && c.due > now && topicOn(ctx.cardIndex[c.id]))
    .map(c => ({ c, r: currentR(c, now) })).sort((a, b) => a.r - b.r).slice(0, n);
}

// ---- notlar
const NOTE_LS = 'oeo-bekleyen-not';
async function restorePendingNote() {
  try {
    const p = JSON.parse(localStorage.getItem(NOTE_LS) || 'null'); if (!p || !p.id) return;
    const cur = ctx.notes[p.id];
    if (!cur || cur.at < p.at) await saveNote(p.id, p.text, (({ id, text, at, ...x }) => x)(p)); else localStorage.removeItem(NOTE_LS);
  } catch { /* bozuk kayıt: yok say */ }
}
export async function saveNote(id, text, extra = {}) {
  const n = { id, text, at: Date.now(), ...extra };
  // Sayfa tam bu anda kapanırsa depo yazması yarım kalabilir; not önce hemen yazılan küçük bir yedeğe konur
  try { localStorage.setItem(NOTE_LS, JSON.stringify(n)); } catch { /* izin yoksa yalnız depo */ }
  const clean = () => { try { const p = JSON.parse(localStorage.getItem(NOTE_LS) || 'null'); if (p && p.id === id && p.at === n.at) localStorage.removeItem(NOTE_LS); } catch { /* yok say */ } };
  if (!text.trim()) { delete ctx.notes[id]; await ctx.store.del('notes', id); clean(); return null; }
  ctx.notes[id] = n; if (await ctx.store.put('notes', n) !== undefined) clean(); return n;
}

/** Çalışma günü 04:00'te döner: gece yarısından sonra çalışan için plan, sınır ve hatırlatma aynı günü görür. */
export const sameDay = (a, b) => startOfDay(a) === startOfDay(b);
export function addedToday(now = Date.now()) {
  return Object.values(ctx.cards).filter(c => c.added && sameDay(c.added, now)).length;
}
export function lastBackupDays() {
  const lb = ctx.settings.lastBackupAt; if (!lb) return null;
  return Math.floor((Date.now() - lb) / 86400000);
}
