// Türkçe metin yardımcıları: güvenli kaçış, harf katlama, sıralama, yazım hatasına dayanıklı eşleşme.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const FOLD = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
/** "İstanbul" ve "istanbul" ile "ISIK" ve "ışık" aynı anahtara iner */
export function fold(s) {
  return String(s ?? '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => FOLD[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
export const lowerTr = s => String(s ?? '').toLocaleLowerCase('tr');
export const upperTr = s => String(s ?? '').toLocaleUpperCase('tr');
const collator = typeof Intl !== 'undefined' ? new Intl.Collator('tr', { sensitivity: 'base' }) : null;
export const compareTr = (a, b) => collator ? collator.compare(a, b) : (a < b ? -1 : a > b ? 1 : 0);

export function tokens(s) { return fold(s).split(/[^a-z0-9]+/).filter(t => t.length > 1); }

/** Sınırlı Damerau-Levenshtein */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** Bir sorgu sözcüğü metin sözcüğüyle eşleşiyor mu (önek ya da küçük yazım hatası) */
export function wordMatch(q, w) {
  if (w.startsWith(q)) return q.length === w.length ? 3 : 2;
  if (q.length >= 4) {
    const lim = q.length >= 8 ? 2 : 1;
    if (editDistance(q, w.slice(0, q.length + 1), lim) <= lim || editDistance(q, w, lim) <= lim) return 1;
  }
  return 0;
}

export function fmtDate(ms) {
  try { return new Date(ms).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; }
}
export function plural(n, w) { return `${n.toLocaleString('tr-TR')} ${w}`; }
