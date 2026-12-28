// Arayüz çekirdeği: simgeler, yönlendirme, iskelet, diyalog, bildirim.
import { esc } from '../lib/tr.js';
export { esc };

// Tek çizgi simge seti (24x24, 1.7 çizgi)
const P = {
  today: '<path d="M4 7h16M4 7v12h16V7M8 3v4M16 3v4"/><path d="M8 12h3v3H8z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  chev: '<path d="M9 18l6-6-6-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 12h8M8 16h6"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 13h7M9 17h5"/>',
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
  wifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><path d="M12 19h.01"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3 14a1.5 1.5 0 0 1 2.5-1.6L8 15"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
export const icon = (n, label) => `<svg class="i" viewBox="0 0 24 24" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${P[n] || ''}</svg>`;

// ---- yönlendirme: sekmeler hash'te (#bugun), alt ekranlar bellekte yığın
export const TABS = [
  { id: 'bugun', label: 'Bugün', icon: 'today' },
  { id: 'mufredat', label: 'Müfredat', icon: 'book' },
  { id: 'tekrar', label: 'Tekrar', icon: 'repeat' },
  { id: 'saha', label: 'Saha', icon: 'compass' },
  { id: 'gelisim', label: 'Gelişimim', icon: 'chart' },
];
const screens = {};
export function register(name, fn) { screens[name] = fn; }
// Her görünüm kendi kaydırma konumunu taşır; geri dönünce liste kaldığı yerde açılır.
const nav = { tab: 'bugun', root: { name: 'bugun', params: {} }, stack: [] };
const topView = () => nav.stack[nav.stack.length - 1] || nav.root;
let leaveGuard = null, guardAsks = null;
/** fn: ekrandan çıkmadan önce çalışır, false dönerse çıkılmaz. asks: şu an soru sorulacak mı (kaydırarak dönüşte ekran önce yerinde tutulur). */
export function setLeaveGuard(fn, asks = null) { leaveGuard = fn; guardAsks = asks; }

async function guardOK() {
  if (!leaveGuard) return true;
  const ok = await leaveGuard();
  if (ok) leaveGuard = guardAsks = null;
  return ok;
}
// ---- telefonun geçmişi: her adım, gösterdiği ekranın tamamını taşır (i: sıra). Kenardan kaydırınca
// telefon hangi adımın resmini gösteriyorsa uygulama da o ekranı çizer; geri de ileri de tek adımdır.
const views = []; let pos = 0;
const snap = () => ({ tab: nav.tab, root: nav.root, stack: [...nav.stack] });
const portable = () => { try { const v = JSON.stringify({ tab: nav.tab, stack: nav.stack.map(x => ({ name: x.name, params: x.params })) }); return v.length < 4000 ? v : ''; } catch { return ''; } };
function mark(how, url) {
  if (how === 'push') { pos++; views.length = pos; }
  views[pos] = snap();
  try { history[how + 'State']({ i: pos, v: portable() }, '', url); } catch { /* geçmişe izin vermeyen çerçeve: yalnız uygulama içi Geri çalışır */ }
}
// Yeniden açılınca kendiliğinden baştan başlamaması gereken çalışmalar
const RUN = new Set(['sinav', 'tekrar-oturum']);
function show(i, saved) {
  const forward = i > pos;
  let v = views[i];
  if (!v) { // sayfa yenilenmeden önceki adım: kaydındaki ekranı kur
    let o = null; try { o = JSON.parse(saved); } catch { /* kayıt yok: sekme kökü */ }
    const t = o && TABS.some(x => x.id === o.tab) ? o.tab : nav.tab;
    const stack = (o && Array.isArray(o.stack) ? o.stack : []).filter(x => screens[x.name]).map(x => ({ name: x.name, params: x.params || {}, y: 0 }));
    v = views[i] = { tab: t, root: { name: t, params: {}, y: 0 }, stack };
    if (stack.length && RUN.has(stack[stack.length - 1].name)) stack[stack.length - 1].closed = true;
  }
  topView().y = window.scrollY;
  pos = i; nav.tab = v.tab; nav.root = v.root; nav.stack = [...v.stack];
  if (forward && RUN.has(topView().name)) topView().closed = true;
  document.documentElement.classList.add('still'); // telefon kendi kaydırma canlandırmasını oynatıyor, üstüne ikincisi binmesin
  render();
}
let moving = null; // süren geçmiş adımı
function step(delta) {
  if (moving) return moving.done;
  const to = pos + delta; let end;
  const done = new Promise(r => { end = r; });
  moving = { done, end: () => { clearTimeout(t); moving = null; end(); } };
  // Geçmişi yanıt vermeyen çerçevede de Geri çalışsın
  const t = setTimeout(() => { if (pos !== to && views[to]) show(to); if (moving) moving.end(); }, 500);
  try { history.go(delta); } catch { /* yukarıdaki süre dolunca elle geçilir */ }
  return done;
}

export async function go(name, params = {}, { replace = false } = {}) {
  if (moving) await moving.done;
  // Çift dokunuş aynı ekranı iki kez açmasın
  const same = () => { const cur = nav.stack[nav.stack.length - 1]; return !replace && !!cur && cur.name === name && JSON.stringify(cur.params) === JSON.stringify(params); };
  if (same() || !(await guardOK()) || same()) return;
  topView().y = window.scrollY;
  if (replace) nav.stack.pop();
  nav.stack.push({ name, params, y: 0 });
  mark(replace ? 'replace' : 'push');
  render();
}
/** Ana sekmede miyiz (açık alt ekran, pencere ya da çalışma yok) */
export const atRoot = () => !nav.stack.length && !openSheet;
export async function back() {
  if (moving || !nav.stack.length) return;
  if (!(await guardOK())) return;
  const p = views[pos - 1], n = nav.stack.length - 1;
  if (p && p.tab === nav.tab && p.stack.length === n && p.stack.every((x, k) => x === nav.stack[k])) return step(-1); // telefonun Geri hareketiyle aynı adım
  nav.stack.pop();
  mark('replace');
  render();
}
export async function tab(id) {
  if (moving) await moving.done;
  if (!(await guardOK())) return;
  nav.tab = TABS.some(t => t.id === id) ? id : 'bugun';
  nav.root = { name: nav.tab, params: {}, y: 0 };
  nav.stack = [];
  mark('replace', '#' + nav.tab);
  render();
}
/** Hareketi azalt: hem sistem ayarı hem uygulamanın kendi ayarı */
export const reduced = () => document.documentElement.dataset.motion === 'az' || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
export const smooth = () => (reduced() ? 'auto' : 'smooth');
// Odak gerektiren akışlar tam ekran açılır: alt menü gizlenir, üstte "Kapat" durur.
const FOCUS = new Set(['sinav', 'tekrar-oturum', 'vaka', 'seviye', 'tek-soru', 'atolye']);
export function initRouter() {
  const h0 = location.hash.slice(1);
  nav.tab = TABS.some(t => t.id === h0) ? h0 : 'bugun';
  nav.root = { name: nav.tab, params: {}, y: 0 };
  if (Number.isInteger(history.state?.i)) pos = history.state.i;
  mark('replace');
  try { history.scrollRestoration = 'manual'; } catch { /* desteklenmiyor */ }
  // Dışarıdan gelen adres değişikliği (yer imi, elle yazma) yeni bir adımdır; uygulamanın kendi adımları popstate ile işlenir
  addEventListener('hashchange', () => { if (history.state) return; const h = location.hash.slice(1); if (TABS.some(t => t.id === h)) { pos++; views.length = pos; tab(h); } });
  addEventListener('popstate', async e => {
    const st = e.state;
    if (!st) return;
    if (!Number.isInteger(st.i)) { nav.stack = []; mark('replace', '#' + nav.tab); render(); return; } // eski sürümden kalan adım
    const delta = st.i - pos;
    if (!delta) { moving?.end(); return; } // zaten bu ekrandayız
    if (openSheet) { openSheet(null); history.go(-delta); return; } // geri hareketi önce açık pencereyi kapatır, ekran yerinde kalır
    if (leaveGuard) {
      if (guardAsks && guardAsks()) { history.go(-delta); if (await guardOK()) step(delta); return; } // önce soru, sonra çıkış
      await guardOK();
    }
    show(st.i, st.v);
    moving?.end();
  });
}

// ---- iskelet
let root;
export function mount(el) { root = el; }
let drawn = null, ticket = 0;
// Bekleyen not yazımları: ekran değişirken ya da sayfa kapanırken beklemeden kaydedilir
const pending = new Set();
export function flushNotes() { for (const f of pending) f(); }
/** Yazdıkça kaydeden alan: yarım saniye durunca, alandan çıkınca ve ekran değişince kaydeder. */
export function autosave(el, save) {
  let t = 0, dirty = false;
  const flush = () => { clearTimeout(t); if (!dirty) return; dirty = false; save(el.value); };
  el.addEventListener('input', () => { dirty = true; clearTimeout(t); t = setTimeout(flush, 500); });
  el.addEventListener('blur', flush);
  pending.add(flush);
}
/** Bilinen hataları sade Türkçeyle anlatır */
function errorText(e) {
  const s = String(e && e.message || e);
  if (/fetch|yüklenemedi|network|load failed|import/i.test(s) || navigator.onLine === false) return 'İçerik indirilemedi. İnternet bağlantını kontrol edip yeniden dene; ilerlemen kayıtlı.';
  return 'Beklenmeyen bir sorun oldu. Yeniden dene; olmazsa geri dön. İlerlemen kayıtlı.';
}
const errorHTML = e => state('alert', 'Bu ekran açılamadı', errorText(e), `<button class="btn primary" data-act="retry">Yeniden dene</button>${nav.stack.length ? '<button class="btn" data-act="back">Geri dön</button>' : ''}`);
const netText = () => navigator.serviceWorker?.controller ? 'İnternet yok. Uygulama çevrimdışı çalışıyor; ilerlemen cihazda kaydediliyor.' : 'İnternet yok. Açık olan dersle çalışmayı sürdürebilirsin; yeni ders açmak için bağlantı gerekir. İlerlemen cihazda kaydediliyor.';
function showNet() { const n = root && root.querySelector('#net'); if (!n) return; n.hidden = navigator.onLine !== false; n.querySelector('span').textContent = n.hidden ? '' : netText(); }

export async function render() {
  const my = ++ticket;
  flushNotes();
  const view = topView();
  const keepY = view === drawn ? window.scrollY : view.y || 0;
  const fn = screens[view.name] || screens.bugun;
  const out = { title: '', body: '', after: null, actions: '', focus: false, prog: '', hideSearch: false };
  try {
    if (view.closed) {
      out.title = 'Çalışma kapandı';
      out.body = state('repeat', 'Bu çalışmadan çıkmıştın', 'İstersen baştan başlat, istersen geri dön. Önceki cevapların kayıtlı.', '<button class="btn primary" data-act="reopen">Baştan başlat</button><button class="btn" data-act="back">Geri dön</button>');
    } else await fn(out, view.params);
  } catch (e) {
    console.error(e);
    out.title = 'Bir sorun çıktı'; out.after = null; out.actions = ''; out.prog = '';
    out.body = errorHTML(e);
  }
  if (my !== ticket) return; // bu ekran yüklenirken başka ekrana geçildi
  drawn = view; pending.clear();
  const hasBack = nav.stack.length > 0;
  const focus = !!(out.focus || FOCUS.has(view.name) || (view.params && view.params.plan));
  const ownH1 = /<h1[\s>]/.test(out.body);
  const tag = ownH1 ? 'div' : 'h1';
  document.documentElement.classList.toggle('focus', focus);
  root.innerHTML = `
  <div class="shell${focus ? ' focus-mode' : ''}">
    <div class="offline" id="net" role="status" hidden>${icon('wifi')} <span></span></div>
    <header class="top"><div class="top-in">
      ${hasBack ? (focus ? `<button class="btn quiet close" data-act="back">Kapat</button>` : `<button class="iconbtn" data-act="back" aria-label="Geri">${icon('back')}</button>`) : ''}
      <${tag} class="top-title${!hasBack && !focus && ownH1 ? ' quiet' : ''}" id="screen-title">${esc(out.title)}</${tag}>
      ${out.prog ? `<span class="prog">${esc(out.prog)}</span>` : ''}
      ${out.actions}
      ${focus ? '' : `${out.hideSearch ? '' : `<button class="iconbtn" data-go="arama" aria-label="Ara">${icon('search')}</button>`}
      ${view.name === 'ayarlar' ? '' : `<button class="iconbtn" data-go="ayarlar" aria-label="Ayarlar">${icon('settings')}</button>`}`}
    </div></header>
    <main id="main" tabindex="-1" aria-labelledby="screen-title">${out.body}</main>
    <nav class="nav" aria-label="Ana menü" ${focus ? 'hidden' : ''}><div class="nav-in">
      ${TABS.map(t => `<a href="#${t.id}" data-tab="${t.id}" ${t.id === nav.tab ? 'aria-current="page"' : ''}>${icon(t.icon)}<span>${t.label}</span></a>`).join('')}
    </div></nav>
  </div>`;
  document.title = (out.title ? out.title + ' · ' : '') + 'Özel Eğitim Öğrenme';
  showNet();
  window.scrollTo(0, keepY);
  const m = root.querySelector('main');
  // Her ekran değişiminde odak ana bölüme: ekran okuyucu yeni ekranın adını duyurur.
  if (m && (hasBack || rendered)) m.focus({ preventScroll: true });
  rendered = true;
  // Sekme köklerinde büyük başlık sayfada; üst çubuktaki başlık kaydırınca görünür.
  const tt = root.querySelector('.top-title.quiet'), h = m && m.querySelector('h1');
  if (tt && h && 'IntersectionObserver' in window) {
    if (titleObs) titleObs.disconnect();
    titleObs = new IntersectionObserver(([e]) => tt.classList.toggle('quiet', e.isIntersecting), { rootMargin: '-64px 0px 0px 0px' });
    titleObs.observe(h);
  } else if (tt) tt.classList.remove('quiet');
  if (out.after) {
    const failed = e => { console.error(e); if (m.isConnected) { setLeaveGuard(null); m.innerHTML = errorHTML(e); } };
    try { await out.after(m); } catch (e) { failed(e); }
  }
}
let rendered = false, titleObs = null;

export function wireGlobal() {
  // Çift dokunuş koruması: ilk dokunuş ekranı değiştirdiyse, aynı noktaya hemen gelen ikinci dokunuş
  // yeni ekrandaki başka bir düğmeye basmasın. Ok düğmeleri art arda basılabilir kalır.
  let last = { t: -1e4, x: 0, y: 0, el: null };
  document.addEventListener('click', e => {
    if (!e.isTrusted || !e.detail) return; // klavye ve kodla gelen tıklamalar
    const same = Math.abs(e.clientX - last.x) < 14 && Math.abs(e.clientY - last.y) < 14 && e.timeStamp - last.t < 350;
    if (same && last.el && !last.el.isConnected && !e.target.closest('[data-up],[data-down]')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    last = { t: e.timeStamp, x: e.clientX, y: e.clientY, el: e.target };
  }, true);
  document.addEventListener('pointerdown', () => document.documentElement.classList.remove('still'), true);
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-tab],[data-go],[data-act="back"],[data-act="retry"],[data-act="reopen"]');
    if (!t) return;
    if (t.dataset.tab) { e.preventDefault(); tab(t.dataset.tab); }
    else if (t.dataset.go) { e.preventDefault(); let p = {}; try { p = t.dataset.p ? JSON.parse(t.dataset.p) : {}; } catch { } go(t.dataset.go, p); }
    else if (t.dataset.act === 'retry') render();
    else if (t.dataset.act === 'reopen') { topView().closed = false; render(); }
    else back();
  });
  // Bağlantı değişince yalnız şerit değişir; ekran yeniden kurulmaz (sınav ve kart oturumu sürer)
  addEventListener('online', showNet); addEventListener('offline', showNet);
  addEventListener('pagehide', flushNotes);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNotes(); });
}
export const link = (name, params, html, cls = 'item') => `<button class="${cls}" data-go="${name}" data-p='${esc(JSON.stringify(params))}'>${html}</button>`;

export function state(ic, title, text, actions = '') {
  return `<div class="state">${icon(ic)}<h3>${esc(title)}</h3><p>${text}</p>${actions ? `<div class="row" style="justify-content:center">${actions}</div>` : ''}</div>`;
}
export const loading = (t = 'Yükleniyor') => `<div aria-busy="true" aria-label="${esc(t)}"><div class="skel" style="width:60%"></div><div class="skel"></div><div class="skel" style="width:80%"></div></div>`;

export function toast(msg, ms = 2600) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

/**
 * Diyalog. buttons: [{label, value, primary, danger}] -> Promise(value)
 * title verilirse pencerenin adı olur. Odak pencerenin içinde döner; arka plan etkisizdir.
 */
let openSheet = null;
/** Açık pencereyi seçim yapılmamış gibi kapatır */
export function closeSheet() { if (openSheet) openSheet(null); }
export function sheet(html, buttons = [{ label: 'Kapat', value: null }], { label = 'Pencere', title = '', onPick = null } = {}) {
  closeSheet();
  return new Promise(resolve => {
    const prev = document.activeElement, t0 = performance.now();
    const shell = document.querySelector('.shell');
    const bg = document.createElement('div');
    bg.className = 'sheet-bg';
    const hid = 'dlg-' + Date.now().toString(36);
    const named = title || /^\s*<h[23][\s>]/.test(html);
    const body = title ? `<h2 id="${hid}">${esc(title)}</h2>${html}` : named ? html.replace(/^\s*<h([23])/, `<h$1 id="${hid}"`) : html;
    bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" ${named ? `aria-labelledby="${hid}"` : `aria-label="${esc(label)}"`}>${body}<div class="row end" style="margin-top:var(--s-5)">${buttons.map((b, i) => `<button class="btn ${b.primary ? 'primary' : b.danger ? 'danger' : ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
    const close = v => { openSheet = null; bg.remove(); document.removeEventListener('keydown', key, true); if (shell) shell.inert = false; prev && prev.isConnected && prev.focus && prev.focus({ preventScroll: true }); resolve(v); };
    openSheet = close;
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); close(null); return; }
      if (e.key !== 'Tab') return;
      const f = [...bg.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !bg.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !bg.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    bg.addEventListener('click', e => { if (e.isTrusted && e.detail && performance.now() - t0 < 300) return; /* açan dokunuşun ikincisi */ if (e.target === bg) close(null); const b = e.target.closest('[data-i]'); if (b) { const v = buttons[+b.dataset.i].value; onPick?.(v); close(v); } });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(bg);
    if (shell) shell.inert = true;
    (bg.querySelector('.btn.primary') || bg.querySelector('button')).focus();
  });
}
/**
 * Onay penceresi. Güvenli seçenek (no) ana düğmedir ve ilk odak ondadır; geri alınamayan seçenek (yes) kırmızı metin düğmesidir.
 * opts: { title, danger = true }
 */
export const confirmBox = (text, yes = 'Evet', no = 'Vazgeç', { title = '', danger = true } = {}) =>
  sheet(`<p>${text}</p>`, danger
    ? [{ label: yes, value: true, danger: true }, { label: no, value: false, primary: true }]
    : [{ label: no, value: false }, { label: yes, value: true, primary: true }], { label: title || 'Onay', title });

export function ring(score) { return `<div class="ring" style="--p:${score}" role="img" aria-label="Ustalık ${score}/100"><span>${score || ''}</span></div>`; }
export function barHTML(p, label) { return `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p)}" aria-label="${esc(label || 'İlerleme')}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`; }
export const seg = (name, opts, val) => `<div class="seg" role="group" aria-label="${esc(name)}">${opts.map(([v, l]) => `<button type="button" data-seg="${esc(name)}" data-v="${esc(v)}" aria-pressed="${String(v) === String(val)}">${esc(l)}</button>`).join('')}</div>`;
export function onSeg(rootEl, name, fn) {
  rootEl.querySelectorAll(`[data-seg="${name}"]`).forEach(b => b.addEventListener('click', () => {
    rootEl.querySelectorAll(`[data-seg="${name}"]`).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    fn(b.dataset.v);
  }));
}
