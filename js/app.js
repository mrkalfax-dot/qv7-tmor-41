// Giriş noktası: veriyi aç, eski kayıtları taşı, ayarları uygula, ekranları kaydet.
import { ctx, boot, loadState } from './ctx.js';
import { mount, initRouter, wireGlobal, render, state, toast, atRoot } from './ui/core.js';
import './ui/today.js';
import './ui/curriculum.js';
import './ui/topic.js';
import './ui/review.js';
import './ui/exam.js';
import './ui/field.js';
import './ui/progress.js';
import './ui/search.js';
import './ui/settings.js';
import './ui/extra.js';
import { startCloud, onLocalWrite, onOtherTab, cloud } from './data/cloud.js';

export function applySettings() {
  const s = ctx.settings, r = document.documentElement;
  if (s.theme === 'light' || s.theme === 'dark') r.setAttribute('data-app-theme', s.theme); else r.removeAttribute('data-app-theme');
  r.setAttribute('data-font', s.font || 'sans');
  r.style.setProperty('--f-scale', String(s.fontScale || 1));
  r.toggleAttribute('data-big', (s.fontScale || 1) >= 1.3);
  r.setAttribute('data-lh', s.lineHeight || 'normal');
  r.setAttribute('data-ls', s.letterSpacing ? '1' : '0');
  r.setAttribute('data-contrast', s.contrast || 'normal');
  r.setAttribute('data-motion', s.reduceMotion ? 'az' : 'normal');
  // Tarayıcı çubuğunun rengi uygulamada seçilen temaya uysun
  const bg = getComputedStyle(r).getPropertyValue('--c-bg').trim();
  if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.dataset.def = m.dataset.def || m.content; m.content = s.theme === 'light' || s.theme === 'dark' ? bg : m.dataset.def; });
}

/** İki sekme açıksa: biri yazınca öbürü durumu yeniden okur; eski liste yenisinin üstüne yazılmaz. */
function syncTabs() {
  if (typeof BroadcastChannel === 'undefined' || ctx.store.kind !== 'idb') { ctx.onWrite = onLocalWrite; return; }
  const ch = new BroadcastChannel('ozel-egitim-ogrenme');
  let out = 0, inn = 0;
  ctx.onWrite = (s, v) => { onLocalWrite(s, v); if (s === 'kv' && v?.key === 'bulut') return; clearTimeout(out); out = setTimeout(() => ch.postMessage('yazildi'), 150); };
  ch.onmessage = () => { clearTimeout(inn); inn = setTimeout(async () => { await loadState(); onOtherTab(); applySettings(); if (atRoot()) render(); }, 200); };
}

async function start() {
  const el = document.getElementById('app');
  mount(el);
  try {
    await boot();
  } catch (e) {
    console.error(e);
    el.innerHTML = `<main>${state('alert', 'Uygulama açılamadı', 'İçerik dosyaları yüklenemedi. İnternet bağlantını kontrol edip yeniden dene; ilerlemen silinmez.', '<button class="btn primary" id="again">Yeniden dene</button>')}</main>`;
    el.querySelector('#again').onclick = () => location.reload();
    return;
  }
  ctx.onStorageError = msg => toast(msg, 7000);
  applySettings();
  syncTabs();
  initRouter();
  // Hesaptaki kayıtlarla birleştirme arka planda sürer. Yeni bir cihazda karşılama ekranından önce kısa süre beklenir.
  const first = startCloud({
    status: () => document.dispatchEvent(new Event('oeo-hesap')),
    changed: () => { applySettings(); ctx.onWrite?.('kv', null); if (atRoot()) render(); },
  });
  if (!ctx.settings.onboarded && cloud.phase === 'bekle') {
    el.innerHTML = '<main><p style="padding:24px" role="status">Hesabındaki kayıtlara bakılıyor…</p></main>';
    await Promise.race([first, new Promise(r => setTimeout(r, 8000))]);
  }
  wireGlobal();
  await render();
  window.__appReady = true;
  // Kayıtların kendiliğinden silinmemesini iste. Chrome ve Safari sormadan karar verir; Firefox pencere açtığı için orada istenmez.
  if (!/firefox/i.test(navigator.userAgent)) try { await navigator.storage?.persist?.(); } catch { /* desteklenmiyor */ }
  if ('serviceWorker' in navigator) {
    try { await navigator.serviceWorker.register('sw.js'); } catch { /* servis çalışanı izinli değilse uygulama yine çalışır */ }
  }
}
start();
