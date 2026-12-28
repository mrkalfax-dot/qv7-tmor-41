// Veri geçişleri. Kural: eski veri silinmez; taşınır ve işaretlenir.
export const SCHEMA = 1;

/** Taslak sayfanın soru kimliği ("7.5#3") -> yeni kimlik ("q-7-5-4") */
export function legacyQuestionId(legacy) {
  const m = /^(\d+)\.(\d+)#(\d+)$/.exec(legacy || '');
  if (!m) return null;
  return `q-${m[1]}-${m[2]}-${+m[3] + 1}`;
}

const FONTS = { 'Atkinson Hyperlegible': 'atkinson', Lexend: 'lexend', Manrope: 'sans' };

/** Eski okuma ayarlarını yeni ayarlara çevir */
export function legacyReading(ra) {
  if (!ra || typeof ra !== 'object') return {};
  const out = {};
  if (ra.f && FONTS[ra.f]) out.font = FONTS[ra.f];
  if (ra.z) out.fontScale = Math.min(2, Math.max(1, +ra.z || 1));
  if (ra.lh) out.lineHeight = 'genis';
  if (ra.ls) out.letterSpacing = true;
  if (ra.hc) out.contrast = 'yuksek';
  if (ra.rm) out.reduceMotion = true;
  return out;
}

/**
 * store: veri katmanı; legacy: {get(key)} (localStorage okuyucu); now: ms
 * Döner: {from, to, moved:{wrong, settings}}
 */
export async function migrate(store, legacy, now = Date.now()) {
  const meta = (await store.get('kv', 'meta')) || { key: 'meta', schema: 0 };
  const report = { from: meta.schema, to: SCHEMA, moved: { wrong: 0, settings: 0 } };
  if (meta.schema >= SCHEMA) return report;
  // 0 -> 1: taslak sayfanın localStorage kayıtları
  const wrong = safe(() => legacy && legacy.get('oea-yanlis'));
  if (wrong && typeof wrong === 'object') {
    const atts = [];
    for (const [lid, count] of Object.entries(wrong)) {
      const qid = legacyQuestionId(lid);
      if (!qid) continue;
      for (let i = 0; i < Math.min(5, +count || 1); i++) atts.push({ q: qid, topic: 't' + lid.split('#')[0].replace('.', '-'), correct: false, conf: 'unsure', at: now - 86400000, mode: 'taslak', legacy: lid });
    }
    for (const a of atts) await store.put('attempts', a);
    const wl = (await store.get('kv', 'wrongList')) || { key: 'wrongList', ids: [] };
    for (const lid of Object.keys(wrong)) { const q = legacyQuestionId(lid); if (q && !wl.ids.includes(q)) wl.ids.push(q); }
    await store.put('kv', wl);
    report.moved.wrong = Object.keys(wrong).length;
  }
  const ra = safe(() => legacy && legacy.get('oea-okuma'));
  const conv = legacyReading(ra);
  if (Object.keys(conv).length) {
    const s = (await store.get('kv', 'settings')) || { key: 'settings' };
    for (const [k, v] of Object.entries(conv)) if (s[k] === undefined) s[k] = v;
    await store.put('kv', s);
    report.moved.settings = Object.keys(conv).length;
  }
  meta.schema = SCHEMA; meta.migratedAt = now; meta.legacy = report.moved;
  await store.put('kv', meta);
  return report;
}

function safe(f) { try { return f(); } catch { return null; } }

export function localLegacy() {
  return { get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } } };
}
