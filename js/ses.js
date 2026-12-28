// Konuyu dinleme: cihazın kendi Türkçe sesi okur. Ses kaydı tutulmaz, hiçbir yere gönderilmez.
const S = () => window.speechSynthesis;
export const sesVar = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
async function sesler() {
  let v = S().getVoices();
  if (!v.length) { await new Promise(r => { const t = setTimeout(r, 1500); S().addEventListener?.('voiceschanged', () => { clearTimeout(t); r(); }, { once: true }); }); v = S().getVoices(); }
  const tr = v.filter(x => /^tr\b/i.test(x.lang.replace('_', '-')));
  return tr.find(x => /premium|enhanced|gelişmiş|natural/i.test(x.name)) || tr.find(x => x.default) || tr[0] || null;
}
/** Uzun metin cümlelere bölünür: iPhone ve Chrome uzun okumayı yarıda kesebiliyor. */
export function parcala(metin) {
  const out = []; let c = '';
  for (const s of String(metin).replace(/\s+/g, ' ').trim().split(/(?<=[.!?…:;])\s+/)) {
    let r = s;
    while (r.length > 220) { const i = r.lastIndexOf(' ', 220), k = i > 60 ? i : 220; if (c) { out.push(c); c = ''; } out.push(r.slice(0, k)); r = r.slice(k).trim(); }
    if ((c + ' ' + r).length > 220) { if (c) out.push(c); c = r; } else c = (c ? c + ' ' : '') + r;
  }
  if (c) out.push(c); return out;
}
let kapat = null, istek = 0;
export function sesKapat() { istek++; kapat?.(); }
const HIZ = [[.85, 'Yavaş'], [1, 'Normal'], [1.25, 'Hızlı']];
export async function sesAc(kok, duyur, ust) {
  sesKapat(); const benim = istek;
  try { S().cancel(); S().speak(new SpeechSynthesisUtterance(' ')); } catch { } // iPhone yalnız dokunuşun içinde başlayan sesi çalar
  const ses = await sesler(); if (benim !== istek || !kok?.isConnected) return;
  if (!ses) { S().cancel(); return duyur('Bu cihazda Türkçe okuma sesi yok. Telefonun erişilebilirlik ayarlarındaki seslendirme bölümünden Türkçe ses indirip yeniden dene.', 7000); }
  const els = [...kok.querySelectorAll('p,li,h2,h3,td')].filter(x => !x.matches('.gor') && !x.closest('[data-sesyok]') && !x.querySelector('p,li') && x.textContent.trim());
  if (!els.length) return;
  const oku = el => { const k = el.cloneNode(true); k.querySelectorAll('.dg').forEach(x => x.remove()); return parcala(k.textContent); };
  let i = 0, j = 0, p = oku(els[0]), acik = true, sira = 0, hiz = 1; try { hiz = HIZ.find(x => String(x[0]) === localStorage.getItem('oeo-hiz'))?.[0] || 1; } catch { }
  const alt = document.getElementById('alt'), cb = document.createElement('div'); cb.className = 'calar'; cb.setAttribute('role', 'group'); cb.setAttribute('aria-label', 'Sesli okuma');
  cb.innerHTML = '<div><button data-ses="geri" aria-label="Önceki paragraf">Önceki</button><button class="cal" data-ses="cal">Duraklat</button><button data-ses="ileri" aria-label="Sonraki paragraf">Sonraki</button><button data-ses="hiz"></button><button data-ses="kapat">Kapat</button></div>';
  document.body.classList.add('dinliyor'); alt.after(cb);
  const yaz = () => { cb.querySelector('[data-ses=cal]').textContent = acik ? 'Duraklat' : 'Devam et'; const h = cb.querySelector('[data-ses=hiz]'); h.textContent = HIZ.find(x => x[0] === hiz)[1]; h.setAttribute('aria-label', 'Okuma hızı: ' + h.textContent); };
  const isaretle = () => { kok.querySelector('.okunuyor')?.classList.remove('okunuyor'); const x = els[i]; const d = x.closest('details'); if (d) d.open = true; x.classList.add('okunuyor'); const r = x.getBoundingClientRect(); if (r.top < ust() + 8 || r.bottom > innerHeight - 100) scrollBy({ top: r.top - ust() - 24, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  const dur = () => { sira++; acik = false; S().cancel(); };
  const bitir = kapat = () => { dur(); cb.remove(); document.body.classList.remove('dinliyor'); kok.querySelector('.okunuyor')?.classList.remove('okunuyor'); if (kapat === bitir) kapat = null; };
  const soyle = () => {
    if (!kok.isConnected) return bitir();
    if (j >= p.length) { i++; j = 0; if (i >= els.length) { bitir(); return duyur('Konunun sonuna geldin.'); } p = oku(els[i]); isaretle(); if (!p.length) return soyle(); }
    const s = sira, u = new SpeechSynthesisUtterance(p[j]); u.lang = 'tr-TR'; u.voice = ses; u.rate = hiz;
    u.onend = () => { if (s === sira) { j++; soyle(); } };
    u.onerror = h => { if (s !== sira || h.error === 'interrupted' || h.error === 'canceled') return; acik = false; yaz(); duyur('Ses durdu. Devam et düğmesiyle sürdürebilirsin.'); };
    S().speak(u);
  };
  const cal = () => { sira++; S().cancel(); acik = true; yaz(); isaretle(); soyle(); };
  const git = d => { i = Math.max(0, Math.min(els.length - 1, i + d)); j = 0; p = oku(els[i]); isaretle(); if (acik) cal(); };
  cb.onclick = e => { const k = e.target.closest('[data-ses]')?.dataset.ses; if (k === 'cal') acik ? (dur(), yaz()) : cal(); else if (k === 'geri') git(-1); else if (k === 'ileri') git(1); else if (k === 'kapat') bitir(); else if (k === 'hiz') { hiz = HIZ[(HIZ.findIndex(x => x[0] === hiz) + 1) % 3][0]; try { localStorage.setItem('oeo-hiz', hiz); } catch { } yaz(); if (acik) cal(); } };
  cal();
}
