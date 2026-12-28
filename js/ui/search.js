// Arama: dersler, konular, kavramlar, sorular ve notlar. Türkçe harfe ve yazım hatasına dayanıklı.
import { register, esc, icon, link } from './core.js';
import { ctx, loadAllCourses, topicTitle } from '../ctx.js';
import { tokens, wordMatch } from '../lib/tr.js';

let idx = null, idxKey = '';
// Ders silinince, geri gelince ya da eklenince dizin yeniden kurulur
const keyNow = () => Object.keys(ctx.courses).join() + '|' + (ctx.settings.customCourses || []).map(c => c.title).join();
async function buildIndex(progress) {
  await loadAllCourses(progress);
  const docs = [];
  for (const c of Object.values(ctx.courses)) docs.push({ k: 'Ders', title: c.title, text: '', go: ['ders', { id: c.id }], w: 3 });
  for (const [tid, m] of Object.entries(ctx.topicMeta)) {
    const t = ctx.cache[m.c].topicById[tid];
    docs.push({ k: 'Konu', title: t.title, text: [t.essence, t.concepts.join(' '), t.body.map(b => b.h + ' ' + b.t).join(' ')].join(' '), go: ['konu', { id: tid }], w: 3, sub: ctx.courses[m.c]?.title || '' });
    for (const c of t.concepts) docs.push({ k: 'Kavram', title: c, text: t.title, go: ['konu', { id: tid }], w: 2 });
    for (const cf of t.confused) docs.push({ k: 'Karıştırılan', title: `${cf.a} / ${cf.b}`, text: cf.diff, go: ['konu', { id: tid }], w: 2 });
  }
  for (const c of Object.values(ctx.cache)) for (const q of c.questions || []) docs.push({ k: 'Soru', title: q.stem.slice(0, 140), text: q.stem + ' ' + (q.e || ''), go: ['konu', { id: q.topic }], w: 1, sub: topicTitle(q.topic) });
  for (const d of docs) prep(d);
  return docs;
}
// Sözcük dağarcığı: her farklı sözcük bir numara alır. Aranan sözcük dağarcıkla bir kez karşılaştırılır,
// sonra belgelerde yalnız numaraya bakılır; böylece yazarken ekran takılmaz.
const vocab = new Map(), words = [];
const ids = s => { const out = new Set(); for (const w of tokens(s)) { let i = vocab.get(w); if (i === undefined) { i = words.length; words.push(w); vocab.set(w, i); } out.add(i); } return Uint32Array.from(out); };
function prep(d) { d.tt = ids(d.title); d.bt = ids(d.text); return d; }
const tableFor = q => { const t = new Uint8Array(words.length); for (let i = 0; i < words.length; i++) t[i] = wordMatch(q, words[i]); return t; };
/** tables: aranan her sözcük için dağarcık puanları (3 aynısı, 2 başlangıcı, 1 küçük yazım hatası). Bütün sözcükler geçmeli. */
function score(d, tables) {
  let s = 0;
  for (const t of tables) {
    let best = 0;
    for (const i of d.tt) { if (t[i] > best) best = t[i]; if (best === 3) break; }
    if (best) { s += best * 3; continue; }
    for (const i of d.bt) { if (t[i] > best) best = t[i]; if (best >= 2) { best = 2; break; } }
    if (!best) return 0;
    s += best;
  }
  return s * d.w;
}

register('arama', async (out, p) => {
  out.title = 'Ara';
  out.hideSearch = true;
  out.body = `<div class="read"><div class="searchbar"><label class="sr" for="q">Ara</label><input type="search" id="q" placeholder="Ders, kavram, soru ya da not ara" value="${esc(p.q || '')}" autocomplete="off" enterkeyhint="search"></div><p class="small muted" id="st" role="status"></p><ul class="list" id="r"></ul></div>`;
  out.after = async m => {
    const inp = m.querySelector('#q'), st = m.querySelector('#st'), r = m.querySelector('#r');
    inp.focus();
    if (!idx || idxKey !== keyNow()) {
      const k = keyNow(); st.textContent = 'Arama hazırlanıyor…';
      const built = await buildIndex((d, n) => { st.textContent = `Arama hazırlanıyor: ${d} / ${n} ders`; });
      idx = built; idxKey = k; st.textContent = '';
      if (!m.isConnected) return;
    }
    const notes = () => Object.values(ctx.notes).filter(n => n.text && n.kind !== 'isaret').map(n => ({ k: 'Not', title: n.title || 'Not', text: n.text, go: n.ref && ctx.topicMeta[n.ref] ? ['konu', { id: n.ref }] : n.kind === 'ders' && ctx.courses[n.ref] ? ['ders', { id: n.ref }] : n.kind === 'saha' ? ['saha-notlari', {}] : ['not', { id: n.id }], w: 2 })).map(prep);
    let tm;
    const run = () => {
      const qt = tokens(inp.value);
      if (!qt.length) { r.innerHTML = ''; st.textContent = 'En az iki harf yaz. "İ" ile "i", "ı" ile "I" aynı sayılır; küçük yazım hatalarını da bulur.'; return; }
      const all = [...idx, ...notes()], tables = qt.map(tableFor);
      const res = all.map(d => ({ d, s: score(d, tables) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, 40);
      st.textContent = res.length ? (res.length === 40 ? 'İlk 40 sonuç' : `${res.length} sonuç`) : '';
      // türe göre grupla; grup içinde en iyi eşleşme önce
      const ORDER = ['Konu', 'Kavram', 'Karıştırılan', 'Ders', 'Not', 'Soru'];
      const groups = ORDER.map(k => [k, res.filter(x => x.d.k === k)]).filter(([, l]) => l.length);
      const row = d => `<li>${link(d.go[0], d.go[1], `<span class="grow"><span class="t">${esc(d.title)}</span>${d.sub || d.k === 'Kavram' || d.k === 'Not' ? `<span class="s">${esc(d.sub || (d.k === 'Kavram' ? d.text : d.text.slice(0, 80)))}</span>` : ''}</span>${icon('chev')}`)}</li>`;
      r.innerHTML = res.length ? groups.map(([k, l]) => `<li class="grp"><h2 class="sub">${{ Konu: 'Konular', Kavram: 'Kavramlar', 'Karıştırılan': 'Karıştırılanlar', Ders: 'Dersler', Not: 'Notların', Soru: 'Sorular' }[k]}</h2></li>${l.map(x => row(x.d)).join('')}`).join('')
        : `<li><div class="state" style="padding:var(--s-5)"><p>"${esc(inp.value)}" için sonuç yok. Daha kısa bir sözcük ya da eş anlamlısını dene.</p></div></li>`;
    };
    inp.oninput = () => { clearTimeout(tm); tm = setTimeout(run, 120); };
    run();
  };
});
