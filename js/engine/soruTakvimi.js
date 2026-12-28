// Bir sorunun ne zaman yeniden geleceği. Yanlış ya da emin olmadan doğru: yarın. Emin ve doğru: 3, 7, 21 gün, sonra takvimden çıkar.
const ADIM = [3, 7, 21], GUN = 86400000;
export function nextQuestionDue(entry, correct, conf, dayStartMs) {
  if (!correct) return { due: dayStartMs + GUN, n: 0 };
  if (conf !== 'sure') return { due: dayStartMs + GUN, n: entry ? entry.n : 0 };
  if (!entry || entry.n >= ADIM.length) return null;
  return { due: dayStartMs + ADIM[entry.n] * GUN, n: entry.n + 1 };
}
