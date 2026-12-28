// FSRS-5 aralıklı tekrar algoritması. Saf fonksiyonlar: aynı girdi, aynı çıktı.
// Notlar: 1 Unuttum, 2 Zor, 3 İyi, 4 Kolay.
export const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = 19 / 81;
const DAY = 86400000;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function retrievability(elapsedDays, stability) {
  if (!stability) return 0;
  return Math.pow(1 + FACTOR * Math.max(0, elapsedDays) / stability, DECAY);
}

export function intervalFor(stability, retention = 0.9, maxDays = 365) {
  const i = stability / FACTOR * (Math.pow(retention, 1 / DECAY) - 1);
  return clamp(Math.round(i), 1, maxDays);
}

const initS = g => Math.max(W[g - 1], 0.1);
const initD = g => clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);

function nextD(d, g) {
  const delta = -W[6] * (g - 3);
  const dp = d + delta * (10 - d) / 9;
  return clamp(W[7] * initD(4) + (1 - W[7]) * dp, 1, 10);
}

function recallS(d, s, r, g) {
  const hard = g === 2 ? W[15] : 1;
  const easy = g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
}

function forgetS(d, s, r) {
  const f = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
  return Math.min(f, s);
}

const shortS = (s, g) => s * Math.exp(W[17] * (g - 3 + W[18]));

/** Boş kart durumu */
export function newCard(id) {
  return { id, s: 0, d: 0, reps: 0, lapses: 0, last: 0, due: 0, state: 'new' };
}

/**
 * Bir kartı notla. card: {s,d,reps,lapses,last,due,state}; now: ms; opts: {retention, maxDays, dayStart}
 * Döner: yeni kart durumu ve kayıt (log).
 */
export function review(card, grade, now, opts = {}) {
  const retention = opts.retention ?? 0.9;
  const maxDays = opts.maxDays ?? 365;
  const g = clamp(Math.round(grade), 1, 4);
  const c = { ...card };
  // Geçen süre takvim günüyle ölçülür: akşam öğrenilip sabah sorulan kart "aynı gün" sayılmaz.
  const elapsed = c.last ? dayDiff(c.last, now, opts.dayStart) : 0;
  const r = c.state === 'new' ? 0 : retrievability(elapsed, c.s);
  let s, d;
  if (c.state === 'new' || !c.s) {
    s = initS(g); d = initD(g);
  } else if (elapsed < 1) {
    s = shortS(c.s, g); d = nextD(c.d, g);
  } else if (g === 1) {
    s = forgetS(c.d, c.s, r); d = nextD(c.d, g);
  } else {
    s = recallS(c.d, c.s, r, g); d = nextD(c.d, g);
  }
  s = clamp(s, 0.1, 36500);
  let days;
  if (g === 1) days = 0; // aynı gün yeniden
  else days = intervalFor(s, retention, maxDays);
  if (g === 2 && c.state === 'new') days = Math.min(days, 1);
  c.s = s; c.d = d; c.reps = (c.reps || 0) + 1;
  if (g === 1 && c.state !== 'new') c.lapses = (c.lapses || 0) + 1;
  c.last = now;
  c.due = g === 1 ? now + 10 * 60000 : startOfDay(now, opts.dayStart) + days * DAY;
  c.state = g === 1 ? 'relearn' : 'review';
  c.ivl = days;
  return { card: c, log: { card: c.id, g, at: now, elapsed: Math.round(elapsed * 100) / 100, r: Math.round(r * 1000) / 1000, s, d, ivl: days } };
}

/** Yerel günün başlangıcı (gün dönümü saati, varsayılan 04:00) */
export function startOfDay(ms, hour = 4) {
  const t = new Date(ms);
  const d = new Date(t.getFullYear(), t.getMonth(), t.getDate(), hour, 0, 0, 0);
  if (t < d) d.setDate(d.getDate() - 1);
  return d.getTime();
}

/** İki an arasındaki çalışma günü farkı (gün 04:00'te döner) */
export function dayDiff(from, to, hour = 4) {
  return Math.max(0, Math.round((startOfDay(to, hour) - startOfDay(from, hour)) / DAY));
}

/** Kartın şu anki hatırlanma olasılığı */
export function currentR(card, now) {
  if (!card || card.state === 'new' || !card.last) return 0;
  return retrievability((now - card.last) / DAY, card.s);
}

/** Bir sonraki aralık önizlemesi (düğmelerin altında gösterilir) */
export function preview(card, now, opts) {
  const out = {};
  for (const g of [1, 2, 3, 4]) out[g] = review(card, g, now, opts).card;
  return out;
}

export function fmtInterval(card, now) {
  const ms = card.due - now;
  if (ms < 3600000) return Math.max(1, Math.round(ms / 60000)) + ' dk';
  const d = dayDiff(now, card.due);
  if (d < 1) return 'bugün';
  if (d < 30) return d + ' gün';
  if (d < 365) return Math.round(d / 30) + ' ay';
  return (Math.round(d / 36.5) / 10).toLocaleString('tr-TR') + ' yıl';
}

/**
 * Biriken tekrarları günlere yay: ara veren kullanıcının önüne yüzlerce kart yığılmaz.
 * dueCards: vadesi gelmiş kartlar; cap: günlük üst sınır.
 * Sıra: önce vadesi geçmiş gerçek tekrarlar (review/relearn; en düşük R önce), sonra yeni kartlar.
 * Yeni kartlar tekrarların bıraktığı yeri doldurur; tekrarlar sınırı aşsa bile yeni kartlara
 * sınırın en çok newShare kadarı ayrılır (yeni kart hiç öğrenilemeden beklemesin diye).
 * Döner: {today, later}
 */
export function spreadBacklog(dueCards, cap, now, newShare = 0.2) {
  const isNew = c => c.state === 'new' || !c.last;
  const rev = dueCards.filter(c => !isNew(c)).sort((a, b) => currentR(a, now) - currentR(b, now) || a.due - b.due);
  const fresh = dueCards.filter(isNew).sort((a, b) => (a.due || 0) - (b.due || 0) || (a.added || 0) - (b.added || 0));
  cap = Math.max(0, cap);
  const newTake = Math.min(fresh.length, Math.max(cap - rev.length, rev.length > cap ? Math.floor(cap * newShare) : 0));
  const revTake = Math.min(rev.length, cap - newTake);
  const today = rev.slice(0, revTake).concat(fresh.slice(0, newTake));
  return { today, later: dueCards.length - today.length };
}
