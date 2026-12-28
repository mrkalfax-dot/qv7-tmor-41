// Aynı kişinin iki cihazdaki kayıtlarını birleştirme kuralları (saf fonksiyonlar).
// Kurallar sıradan bağımsızdır: hangi cihaz önce gelirse gelsin sonuç aynı olur ve hiçbir çalışma kaybolmaz.

/** Anahtarları sıralı JSON: iki cihaz aynı kaydı farklı alan sırasıyla tutsa da eşit sayılır. */
export function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(x => canon(x === undefined ? null : x)).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
export const slot = (id, n) => parseInt(hash(id), 36) % n;

/** Kart: son tekrarı yeni olan geçerli; eşitse daha erken sorulacak olan. */
export function joinCard(a, b) {
  if (!a) return b; if (!b) return a;
  const d = (a.last || 0) - (b.last || 0) || (a.reps || 0) - (b.reps || 0) || (b.due || 0) - (a.due || 0);
  if (d) return d > 0 ? a : b;
  return canon(a) >= canon(b) ? a : b;
}
const RANK = { new: 0, started: 1, done: 2 };
/** Konu: son değişen geçerli; ama bir cihazda biten konu, öbüründe yalnız açıldı diye geri düşmez. */
export function joinTopic(a, b) {
  if (!a) return b; if (!b) return a;
  const u = (a.updated || 0) - (b.updated || 0);
  const [n, o] = u > 0 || (u === 0 && canon(a) >= canon(b)) ? [a, b] : [b, a];
  const r = { ...o, ...n };
  r.status = (RANK[o.status] || 0) > (RANK[n.status] || 0) ? o.status : n.status;
  const pick = (k, f) => { const xs = [a[k], b[k]].filter(x => x); if (xs.length) r[k] = f(...xs); };
  pick('doneAt', Math.max); pick('startedAt', Math.min); pick('openedAt', Math.max); pick('updated', Math.max);
  return r;
}
/** Not: son yazılan geçerli. */
export function joinNote(a, b) {
  if (!a) return b; if (!b) return a;
  const d = (a.at || 0) - (b.at || 0);
  if (d) return d > 0 ? a : b;
  return canon(a) >= canon(b) ? a : b;
}

// ---- tek tek damgalanan öğeler: {anahtar: {t, v}} ya da silinmişse {t, x: 1}
const same = (a, b) => canon(a) === canon(b);
/**
 * Cihazdaki güncel öğeleri son bilinen damgalarla karşılaştırır; değişene, eklenene ve silinene yeni damga vurur.
 * skip(k, v): daha önce damgalanmamış ve varsayılan değerde olan öğeler gönderilmez.
 */
export function stampEls(marks, cur, now, skip = () => false) {
  let ch = false;
  for (const [k, v] of Object.entries(cur)) {
    const m = marks[k];
    if (!m) { if (skip(k, v)) continue; marks[k] = { t: now, v }; ch = true; }
    else if (m.x || !same(m.v, v)) { marks[k] = { t: Math.max(now, m.t + 1), v }; ch = true; }
  }
  for (const [k, m] of Object.entries(marks)) if (!m.x && !(k in cur)) { marks[k] = { t: Math.max(now, m.t + 1), x: 1 }; ch = true; }
  return ch;
}
/** Uzaktaki damgalar yeniyse alınır. Döner: cihazda değişmesi gereken anahtarlar */
export function mergeEls(marks, remote) {
  const out = [];
  for (const [k, r] of Object.entries(remote)) {
    const m = marks[k];
    if (!r || typeof r.t !== 'number') continue;
    if (!m || r.t > m.t || (r.t === m.t && canon(r) > canon(m))) { if (!m || canon(m) !== canon(r)) { marks[k] = r; out.push(k); } }
  }
  return out;
}

export const attKey = a => `${a.at}|${a.q}|${a.mode || ''}`;
export const logKey = l => `${l.at}|${l.card}|${l.g}`;
/** Altı saatlik dilim: belge küçük kalır, eski dilimler bir daha değişmez. */
export function slice(at) { const d = new Date(at); return Number.isNaN(+d) ? '0' : d.toISOString().slice(0, 10) + '-' + Math.floor(d.getUTCHours() / 6); }
