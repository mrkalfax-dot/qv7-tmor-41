// Bugünün planı: önce yanlış inanış soruları, sonra vadesi gelen tekrarlar, bir yeni konu,
// vadesi gelen sorular ve bir uygulama sorusu; hepsi seçilen süreye sığdırılır.
import { spreadBacklog } from './fsrs.js';

export const COST = { card: 20, newTopicTeach: 8 * 60, newTopicRemind: 3 * 60, question: 120, reteach: 6 * 60 };

/**
 * input: {minutes, now, dueCards, reviewCap, nextTopic, appQuestion, reteach:[topicIds],
 *         reask:[qids] (emin olup yanlış yapılan sorular, aynen yeniden sorulur), dueQuestions:[qids]}
 * Döner: {steps:[{kind, ...}], seconds, deferred, backlog}
 *  - backlog: birikmiş tekrar bugünkü sürenin iki katından fazlaysa yeni konu açılmaz (önce birikim erir).
 */
export function planToday(input) {
  const { minutes = 15, now = Date.now(), dueCards = [], reviewCap = 200, nextTopic = null, appQuestion = null,
    reteach = [], reask = [], dueQuestions = [] } = input;
  let budget = minutes * 60;
  const steps = [];
  const asked = new Set();
  // 1) Yanlış inanışlar önce: sorunun kendisi yeniden sorulur (geri getirme), en çok 2 soru
  if (reask.length) {
    for (const q of reask.slice(0, minutes >= 15 ? 2 : 1)) {
      if (budget < COST.question) break;
      steps.push({ kind: 'question', q, why: 'reask' }); asked.add(q); budget -= COST.question;
    }
  } else if (reteach.length && budget >= COST.reteach + COST.card * 5) {
    steps.push({ kind: 'reteach', topic: reteach[0] });
    budget -= COST.reteach;
  }
  // 2) Tekrarlar: süreye ve günlük sınıra göre; vadesi geçmiş tekrarlar yeni kartlardan önce
  const byTimeAll = Math.floor(budget / COST.card);
  const backlog = dueCards.filter(c => c.state !== 'new' && c.last).length > byTimeAll * 2;
  const topic = backlog ? null : nextTopic;
  const reserveNew = topic && minutes >= 15 ? COST.newTopicTeach : 0;
  const dq = dueQuestions.filter(q => !asked.has(q)).slice(0, minutes >= 30 ? 3 : minutes >= 15 ? 2 : 1);
  const reserveQ = appQuestion || dq.length ? COST.question : 0;
  const reviewBudget = Math.max(0, budget - reserveNew - reserveQ);
  const byTime = Math.floor(reviewBudget / COST.card);
  const { today } = spreadBacklog(dueCards, Math.min(reviewCap, byTime), now);
  if (today.length) { steps.push({ kind: 'review', cards: today.map(c => c.id) }); budget -= today.length * COST.card; }
  // 3) Yeni konu
  if (topic && budget >= COST.newTopicRemind) {
    const depth = budget >= COST.newTopicTeach ? 'ogret' : 'hatirlat';
    steps.push({ kind: 'topic', topic, depth });
    budget -= depth === 'ogret' ? COST.newTopicTeach : COST.newTopicRemind;
  }
  // 4) Vadesi gelen sorular (aralıklı soru tekrarı), sonra bir uygulama sorusu
  for (const q of dq) {
    if (budget < COST.question * 0.5) break;
    steps.push({ kind: 'question', q, why: 'due' }); asked.add(q); budget -= COST.question;
  }
  if (appQuestion && !asked.has(appQuestion) && budget >= COST.question * 0.5) { steps.push({ kind: 'question', q: appQuestion, why: 'app' }); budget -= COST.question; }
  return { steps, seconds: minutes * 60 - Math.max(0, budget), deferred: Math.max(0, dueCards.length - today.length), backlog };
}

/**
 * Sıradaki yeni konu. Dersler arasında, ders ağırlığına (courses[id].w: ÖABT bölüm payı) oranla
 * dönüşümlü seçilir: açılan konu sayısı ağırlığına göre en geride kalan dersin sıradaki konusu verilir.
 * Aynı dersten art arda en çok 2 yeni konu açılır. Ders içinde ünite sırası korunur.
 * Seviye belirlemede "biliyor" çıkan konular dersin sonuna bırakılır.
 * order: izin verilen dersler (gizliler çıkarılmış, eşitlikte öncelik sırası); topicState: {id: {status, openedAt, placement}}
 * opts.prereq: {topicId: [önkoşul]} verilirse açılmamış ön koşul önce önerilir.
 * opts.prefer: seçilen uzmanlık yolunun konuları. Son açılan konu bu yoldan değilse sıradaki konu yoldan gelir.
 */
export function nextNewTopic(order, courses, topicState, opts = {}) {
  const isNew = t => { const st = topicState[t]; return !st || st.status === 'new'; };
  const known = t => topicState[t]?.placement === 'biliyor';
  const courseOf = {};
  const cand = [];
  for (const [rank, cid] of order.entries()) {
    const c = courses[cid];
    if (!c || !c.units) continue;
    const ts = c.units.flatMap(u => u.topics);
    if (!ts.length) continue;
    for (const t of ts) courseOf[t] = cid;
    const fresh = ts.filter(t => isNew(t) && !known(t));
    const later = ts.filter(t => isNew(t) && known(t));
    if (!fresh.length && !later.length) continue;
    const opened = ts.length - fresh.length;
    const w = c.w > 0 ? c.w : 0.5;
    cand.push({ cid, rank, next: fresh[0] || later[0], onlyKnown: !fresh.length, score: (opened + 1) / w });
  }
  if (!cand.length) return null;
  const withPre = t => (opts.prereq?.[t] || []).find(p => isNew(p) && courseOf[p] !== undefined) || t;
  if (opts.prefer?.length) {
    const path = new Set(opts.prefer);
    const last = Object.values(topicState).filter(s => s && s.status !== 'new' && s.openedAt).sort((a, b) => b.openedAt - a.openedAt)[0];
    const next = opts.prefer.find(t => courseOf[t] !== undefined && isNew(t) && !known(t));
    if (next && !(last && path.has(last.id))) return withPre(next);
  }
  // son açılan iki konunun dersi aynıysa o ders bu kez atlanır
  const recent = Object.values(topicState).filter(s => s && s.status !== 'new' && s.openedAt && courseOf[s.id])
    .sort((a, b) => b.openedAt - a.openedAt).slice(0, 2).map(s => courseOf[s.id]);
  const blocked = recent.length === 2 && recent[0] === recent[1] ? recent[0] : null;
  const real = cand.filter(x => !x.onlyKnown);
  const pool = real.length ? real : cand;
  const free = pool.filter(x => x.cid !== blocked);
  const choices = free.length ? free : pool;
  choices.sort((a, b) => a.score - b.score || a.rank - b.rank);
  return withPre(choices[0].next);
}

/** Açılmamış ön koşullar */
export function missingPrereqs(topic, topicState) {
  return (topic.prereq || []).filter(p => !topicState[p] || topicState[p].status === 'new');
}

/**
 * Soru takvimi (saf): bir denemeden sonra sorunun bir sonraki soruluş zamanı.
 * entry: {due, n} | undefined; dayStartMs: bugünün başlangıcı. Döner: yeni entry ya da null (takvimden çık).
 * Yanlış: ertesi gün. Doğru ama emin değil: ertesi gün. Takvimdeki soru doğru ve emin: 3, 7, 21 gün sonra; sonra çıkar.
 */
export const QSTEPS = [3, 7, 21];
export function nextQuestionDue(entry, correct, conf, dayStartMs) {
  const DAY = 86400000;
  if (!correct) return { due: dayStartMs + DAY, n: 0 };
  if (conf !== 'sure') return { due: dayStartMs + DAY, n: entry ? entry.n : 0 };
  if (!entry) return null;
  if (entry.n >= QSTEPS.length) return null;
  return { due: dayStartMs + QSTEPS[entry.n] * DAY, n: entry.n + 1 };
}

/**
 * Sınava göre tempo: kalan konuları, son 21 gün yalnız tekrar ve prova kalacak biçimde günlere böler.
 * Döner: {perDay, studyDays, onTrackPct} ya da sınav tarihi yoksa null.
 * onTrackPct: günde 1 yeni konu temposuyla sınava kadar bitecek konu oranı (%).
 */
export function examPace(remainingTopics, daysLeft, currentPerDay = 1) {
  if (daysLeft == null) return null;
  const studyDays = Math.max(0, daysLeft - 21);
  const perDay = remainingTopics ? Math.ceil(remainingTopics / Math.max(1, studyDays)) : 0;
  const onTrackPct = remainingTopics ? Math.min(100, Math.round(100 * currentPerDay * studyDays / remainingTopics)) : 100;
  return { perDay, studyDays, onTrackPct };
}
