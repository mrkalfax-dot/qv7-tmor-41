// Konuyu sesli dinleme: cihazın kendi Türkçe sesi okur. Ücretsizdir, ses kaydı tutulmaz, hiçbir yere gönderilmez.
import { icon, seg, onSeg, toast, smooth } from './core.js';

const S = () => window.speechSynthesis;
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
async function voices() {
  let v = S().getVoices();
  if (!v.length) { await new Promise(r => { const t = setTimeout(r, 1500); S().addEventListener?.('voiceschanged', () => { clearTimeout(t); r(); }, { once: true }); }); v = S().getVoices(); }
  return v;
}
const best = v => { const tr = v.filter(x => /^tr\b/i.test(x.lang.replace('_', '-'))); return tr.find(x => /premium|enhanced|gelişmiş|natural/i.test(x.name)) || tr.find(x => x.default) || tr[0] || null; };
/** Uzun metin cümlelere bölünür: iPhone ve Chrome uzun okumayı yarıda kesebiliyor. */
export function pieces(text) {
  const out = []; let cur = '';
  for (const s of String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?…:;])\s+/)) {
    let r = s;
    while (r.length > 220) { const i = r.lastIndexOf(' ', 220); const k = i > 60 ? i : 220; if (cur) { out.push(cur); cur = ''; } out.push(r.slice(0, k)); r = r.slice(k).trim(); }
    if ((cur + ' ' + r).length > 220) { if (cur) out.push(cur); cur = r; } else cur = (cur ? cur + ' ' : '') + r;
  }
  if (cur) out.push(cur);
  return out;
}
const READ = '.prose .ess, #ozet p, #anlatim h3, #anlatim p:not(.bx-l), #anlatim li, #sinif h2, #sinif .panel p, #karistirilan h2, #karistirilan h3, #karistirilan p, #yarin h2, #yarin li, #derin h2, #derin p, #derin li';

export function mountPlayer(m, btn) {
  let els = [], i = 0, parts = [], j = 0, on = false, token = 0, rate = 1, voice = null, bar = null, watch = 0;
  try { rate = [0.85, 1.25].find(x => String(x) === localStorage.getItem('oeo-hiz')) || 1; } catch { /* izin yok */ }
  const mark = () => { m.querySelectorAll('.speaking').forEach(x => x.classList.remove('speaking')); const e = els[i]; if (!e) return; e.classList.add('speaking'); const r = e.getBoundingClientRect(); if (r.top < 80 || r.bottom > innerHeight - 170) e.scrollIntoView({ block: 'center', behavior: smooth() }); };
  const ui = () => { if (!bar) return; bar.querySelector('#pp').innerHTML = on ? 'Duraklat' : 'Devam et'; bar.querySelector('#pos').textContent = `${Math.min(i + 1, els.length)} / ${els.length}`; };
  const stop = () => { token++; on = false; S().cancel(); };
  const close = () => { stop(); clearInterval(watch); if (bar) bar.remove(); bar = null; m.querySelectorAll('.speaking').forEach(x => x.classList.remove('speaking')); btn.hidden = false; };
  function say() {
    if (!m.isConnected) { close(); return; }
    if (j >= parts.length) { i++; j = 0; if (i >= els.length) { close(); toast('Konunun sonuna geldin.'); return; } parts = pieces(els[i].textContent); mark(); ui(); if (!parts.length) { say(); return; } }
    const my = token, u = new SpeechSynthesisUtterance(parts[j]);
    u.lang = 'tr-TR'; if (voice) u.voice = voice; u.rate = rate;
    u.onend = () => { if (my !== token) return; j++; say(); };
    u.onerror = e => { if (my !== token || e.error === 'interrupted' || e.error === 'canceled') return; on = false; ui(); toast('Ses durdu. Devam et düğmesine dokunup sürdürebilirsin.'); };
    S().speak(u);
  }
  const play = () => { token++; S().cancel(); on = true; ui(); mark(); say(); };
  const jump = d => { i = Math.max(0, Math.min(els.length - 1, i + d)); j = 0; parts = pieces(els[i].textContent); mark(); if (on) play(); else ui(); };
  btn.onclick = async () => {
    // iPhone yalnız dokunuşun içinde başlayan sesi çalar: boş bir okuma hemen başlatılır
    try { S().cancel(); S().speak(new SpeechSynthesisUtterance(' ')); } catch { /* yok say */ }
    voice = best(await voices());
    if (!m.isConnected) return;
    if (!voice) { S().cancel(); toast('Bu cihazda Türkçe okuma sesi bulunamadı. Telefonunun erişilebilirlik ayarlarındaki seslendirme bölümünden Türkçe ses indirip yeniden dene.', 7000); return; }
    els = [...m.querySelectorAll(READ)].filter(e => e.textContent.trim()); i = 0; j = 0; parts = els.length ? pieces(els[0].textContent) : [];
    if (!els.length) return;
    btn.hidden = true;
    bar = document.createElement('div'); bar.className = 'player'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Sesli okuma');
    bar.innerHTML = `<div class="row"><button class="iconbtn" id="pv" aria-label="Önceki paragraf">${icon('back')}</button><button class="btn primary" id="pp">Duraklat</button><button class="iconbtn" id="nx" aria-label="Sonraki paragraf">${icon('chev')}</button><span class="small muted" id="pos"></span></div><div class="row">${seg('Hız', [[0.85, 'Yavaş'], [1, 'Normal'], [1.25, 'Hızlı']], rate)}<span class="spacer"></span><button class="btn quiet" id="pc">Kapat</button></div>`;
    m.querySelector('article').appendChild(bar);
    bar.querySelector('#pp').onclick = () => { if (on) { stop(); ui(); } else play(); };
    bar.querySelector('#pv').onclick = () => jump(-1); bar.querySelector('#nx').onclick = () => jump(1); bar.querySelector('#pc').onclick = close;
    onSeg(bar, 'Hız', v => { rate = +v; try { localStorage.setItem('oeo-hiz', v); } catch { /* izin yok */ } if (on) play(); });
    watch = setInterval(() => { if (!m.isConnected) close(); }, 300);
    play();
  };
}
export const speakButton = () => canSpeak() ? `<button class="btn sm" id="listen">${icon('play')} Dinle</button>` : '';
