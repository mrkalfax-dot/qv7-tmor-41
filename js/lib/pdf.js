// Konuyu A4 PDF yapar. Kitaplık ve yazı tipi yalnız ilk istekte yüklenir.
let kit = null;
async function load() {
  const b64 = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' yüklenemedi'); const a = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
  const [m, n, b] = await Promise.all([import('../vendor/jspdf.js'), b64('fonts/manrope-400.ttf'), b64('fonts/manrope-700.ttf')]);
  return { jsPDF: m.jsPDF, n, b };
}
const INK = [38, 41, 46], SOFT = [100, 104, 110], LEAD = [45, 76, 104], LINE = [214, 211, 203];
const clean = s => String(s ?? '').normalize('NFC').replace(/\u0304/g, '').replace(/\u00a0/g, ' ');

/** t: konu; o: {course, full} -> Blob */
export async function topicPDF(t, { course = '', full = true } = {}) {
  kit = kit || load().catch(e => { kit = null; throw e; });
  const k = await kit;
  const d = new k.jsPDF({ unit: 'mm', format: 'a4', compress: true });
  d.addFileToVFS('n.ttf', k.n); d.addFont('n.ttf', 'M', 'normal'); d.addFileToVFS('b.ttf', k.b); d.addFont('b.ttf', 'M', 'bold');
  d.setProperties({ title: clean(t.title) });
  const L = 20, R = 190, TOP = 20, BOT = 276; let y = TOP;
  const room = h => { if (y + h > BOT) { d.addPage(); y = TOP; } };
  const text = (s, { size = 10.5, bold = false, color = INK, x = L, w = R - x, gap = 2.4, lead = 1.45, mark = '', keep = 0 } = {}) => {
    d.setFont('M', bold ? 'bold' : 'normal'); d.setFontSize(size); d.setTextColor(...color);
    const lh = size * 0.3528 * lead, ls = d.splitTextToSize(clean(s), w);
    room(Math.min(ls.length, 2) * lh + keep);
    ls.forEach((l, i) => { room(lh); d.setFont('M', bold ? 'bold' : 'normal'); d.setFontSize(size); d.setTextColor(...color); if (!i && mark) d.text(mark, x - 6, y + lh * .75); d.text(l, x, y + lh * .75); y += lh; });
    y += gap;
  };
  const h2 = s => { y += 3; text(s, { size: 14, bold: true, color: LEAD, gap: 1.5, keep: 14 }); };
  const h3 = s => text(s, { size: 11.5, bold: true, gap: 1, keep: 10 });
  const rich = s => { for (const l of String(s || '').split('\n')) { const x = l.trim(); if (!x) continue; const m = /^(\d+)[.)] (.*)/.exec(x); if (/^[-•] /.test(x)) text(x.slice(2), { x: L + 6, mark: '•', gap: 1 }); else if (m) text(m[2], { x: L + 8, mark: m[1] + '.', gap: 1 }); else text(x); } };
  const table = v => {
    const rows = v.rows.map(r => r.map(clean)), n = Math.max(...rows.map(r => r.length)), w = (R - L) / n;
    if (v.title) h3(v.title);
    d.setFontSize(9);
    rows.forEach((r, i) => {
      const bold = i === 0 && v.type === 'table'; d.setFont('M', bold ? 'bold' : 'normal'); d.setFontSize(9);
      const cells = r.map(c => d.splitTextToSize(c, w - 3)), h = Math.max(...cells.map(c => c.length)) * 4.4 + 3;
      room(Math.min(h, BOT - TOP)); d.setFont('M', bold ? 'bold' : 'normal'); d.setFontSize(9); d.setTextColor(...INK);
      cells.forEach((c, j) => d.text(c, L + j * w + 1, y + 4.2, { lineHeightFactor: 1.38 }));
      y += h; d.setDrawColor(...LINE); d.line(L, y, R, y);
    });
    y += 4;
  };
  text(course, { size: 9.5, color: SOFT, gap: 1 });
  text(t.title, { size: 20, bold: true, lead: 1.25, gap: 4 });
  text(t.essence, { size: 12, bold: true, lead: 1.4, gap: 3 });
  text(t.summary);
  if (full) { h2('Anlatım'); for (const b of t.body) { h3(b.h); rich(b.t); } if (t.classroom) { h2('Sınıftan örnek'); rich(t.classroom); } }
  if (full && t.examples?.length) { h2('Örnek ve örnek olmayan'); for (const e of t.examples) { text('Örnek: ' + e.good, { gap: 1 }); text('Örnek değil: ' + e.bad, { gap: 1 }); text(e.why, { size: 9.5, color: SOFT }); } }
  if (t.confused?.length) { h2('Karıştırılanlar'); for (const c of t.confused) { h3(`${c.a} ile ${c.b}`); text(c.diff); } }
  if (t.visual?.rows?.length) { h2('Özet tablo'); table(t.visual); }
  if (t.tomorrow?.length) { h2('Yarın sınıfta'); t.tomorrow.forEach((x, i) => text(x, { x: L + 8, mark: i + 1 + '.', gap: 1 })); }
  h2('Kendini yokla'); for (const c of (full ? t.cards : t.cards.slice(0, 6))) { text(c.f, { bold: true, gap: .5, keep: 6 }); text(c.b); }
  if (full && t.sources?.length) { h2('Kaynak'); for (const s of t.sources) text(s, { size: 9, color: SOFT, gap: .8 }); }
  if (full && t.verify?.length) { h2('Doğrulanacak bilgi'); for (const s of t.verify) text(s, { size: 9, color: SOFT, x: L + 6, mark: '•', gap: .8 }); }
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) { d.setPage(i); d.setFont('M', 'normal'); d.setFontSize(8.5); d.setTextColor(...SOFT); d.text(clean(t.title).slice(0, 80), L, 287); d.text(`${i} / ${n}`, R, 287, { align: 'right' }); }
  return d.output('blob');
}
export const fileName = s => String(s).toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }[c])).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'konu';
