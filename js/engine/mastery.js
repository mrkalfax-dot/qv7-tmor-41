// Ustalık hesabı (0-100). Saf fonksiyon: denemeler + kart durumları -> puan ve gerekçe.
import { currentR } from './fsrs.js';

const DAY = 86400000;
// Arayüzde iki düzey var: Eminim / Emin değilim. 'guess' eski kayıtlar için okunur.
export const CONF = { sure: 'Eminim', unsure: 'Emin değilim', guess: 'Emin değilim' };

/** Tek bir denemenin kanıt değeri (0-1) */
export function attemptValue(a) {
  if (a.correct) return a.conf === 'sure' ? 1 : a.conf === 'guess' ? 0.45 : 0.6;
  return 0;
}

/**
 * attempts: [{at, correct, conf, bloom, ms, mode}], cards: [{s,last,state}], now
 * Döner: {score, parts:{accuracy, retention, evidence, application}, reasons:[...], misconceptions}
 */
export function mastery(attempts = [], cards = [], now = Date.now(), halfLifeDays = 45) {
  let wsum = 0, vsum = 0, n = 0, appW = 0, appV = 0, mis = 0;
  for (const a of attempts) {
    if (a.skip) continue; // boş bırakılan soru kanıt değildir
    const age = Math.max(0, (now - a.at) / DAY);
    let w = Math.pow(0.5, age / halfLifeDays);
    const app = (a.bloom || 1) >= 3;
    if (app) w *= 1.5;
    if (a.mode === 'konu') w *= 0.5; // okuduktan hemen sonraki mini sınav: gecikmeli denemeden zayıf kanıt
    let v = attemptValue(a);
    if (a.correct && a.ms && a.ms > 90000) v *= 0.85; // çok uzun düşünme: daha zayıf kanıt
    wsum += w; vsum += w * v; n++;
    if (app) { appW += w; appV += w * v; }
    if (!a.correct && a.conf === 'sure') mis++;
  }
  const seen = cards.filter(c => c && c.state && c.state !== 'new');
  const retention = seen.length ? seen.reduce((s, c) => s + currentR(c, now), 0) / seen.length : null;
  const accuracy = wsum ? vsum / wsum : null;
  const application = appW ? appV / appW : null;
  // Kanıt miktarı: az veriyle yüksek puan verilmez
  const evidence = (wsum + seen.length * 0.5) / (wsum + seen.length * 0.5 + 3);
  let base;
  if (accuracy == null && retention == null) base = 0;
  else if (accuracy == null) base = retention;
  else if (retention == null) base = accuracy;
  else base = 0.65 * accuracy + 0.35 * retention;
  if (application != null && application < 0.5) base *= 0.85; // uygulama sorusunda zorlanıyorsa
  const score = Math.round(100 * base * evidence);
  const reasons = [];
  if (accuracy != null) reasons.push(`Son soruların ağırlıklı doğruluğu %${Math.round(accuracy * 100)} (eski denemeler zamanla daha az sayılır).`);
  else reasons.push('Bu konuda henüz soru çözmedin.');
  if (retention != null) reasons.push(`Kartlarını bugün hatırlama olasılığın yaklaşık %${Math.round(retention * 100)}.`);
  if (application != null) reasons.push(`Uygulama ve vaka sorularında başarın %${Math.round(application * 100)}.`);
  if (evidence < 0.6) reasons.push('Veri az olduğu için puan temkinli tutuldu; birkaç soru daha çözünce netleşir.');
  if (mis) reasons.push(`${mis} soruda "eminim" deyip yanlış yaptın; bunlar yanlış inanış listende.`);
  return { score, parts: { accuracy, retention, application, evidence }, reasons, misconceptions: mis, n };
}

export function band(score) {
  if (score >= 80) return { id: 'saglam', label: 'Sağlam' };
  if (score >= 55) return { id: 'gelisiyor', label: 'Gelişiyor' };
  if (score > 0) return { id: 'zayif', label: 'Zayıf' };
  return { id: 'yok', label: 'Başlanmadı' };
}
