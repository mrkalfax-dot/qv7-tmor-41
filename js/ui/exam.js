// Sınav modları, sınav oturumu, sonuç analizi ve seviye belirleme.
import { register, esc, icon, link, toast, setLeaveGuard, confirmBox, closeSheet, go, render } from './core.js';
import { ctx, loadCourse, loadAllCourses, recordAttempt, topicTitle, getQuestion, putKV, getKV, saveSettings, setTopicState, introduceCards, courseSem, tstate, scheduleQuestions, liveQs, delKV } from '../ctx.js';
import { buildWeighted, pickBalanced, shuffle, analyze } from '../engine/scoring.js';
import { mountQuestion, reviewHTML } from './question.js';
import { isoWeek } from './today.js';
import { plural } from '../lib/tr.js';

const MODES = {
  konu: 'Konu sınavı', ders: 'Ders sınavı', donem: 'Dönem sonu sınavı', karisik: 'Karışık sınav', yanlis: 'Yalnız yanlışlarım',
  yanilgi: 'Emin olup yanıldıklarım', surpriz: 'Sürpriz sınav', oabt: 'ÖABT provası', 'ags-eb': 'AGS: Eğitim bilimleri', 'ags-mev': 'AGS: Mevzuat',
};
let exams = null;
async function loadExams() {
  if (!exams) { const r = await fetch('content/exams.json'); if (!r.ok) throw new Error('exams.json yüklenemedi'); exams = await r.json(); }
  return exams;
}
// Açılmış konular; silinen derslerin konuları sayılmaz
const openedTopics = () => Object.values(ctx.topicState).filter(t => t.status !== 'new' && ctx.topicMeta[t.id]).map(t => t.id);
/** ÖABT provaları, eskiden yeniye. Her prova kendi kimliğini (run) taşır; eski kayıtlar bir saatten uzun aradan ayrılır. */
export function recentRuns(attempts) {
  const runs = []; let prev = null;
  for (const a of attempts.filter(a => a.mode === 'oabt').sort((x, y) => x.at - y.at)) {
    if (!prev || (a.run || prev.run ? a.run !== prev.run : a.at - prev.at > 3600000)) runs.push([]);
    runs[runs.length - 1].push(a); prev = a;
  }
  return runs;
}
/** Son n provada çıkan sorular */
export const recentRunQuestions = (attempts, n = 2) => new Set(recentRuns(attempts).slice(-n).flat().map(a => a.q));
/** Yarım kalan sınav (sayfa yenilense de sürdürülebilir). Silinmiş dersin sorusu kaldıysa ya da çok eskiyse gösterilmez. */
export async function activeExam() {
  const a = await getKV('activeExam', null);
  return a && a.qids && Date.now() - a.at < 7 * 86400000 && (a.items.length || a.end) ? { ...a, title: MODES[a.params.mode] || 'Sınav' } : null;
}
export const resumeHTML = a => a ? `<section class="sect"><div class="panel soft"><h2 class="sub">Yarım kalan sınav</h2><p>${esc(a.title)}: ${a.qids.length} sorudan ${a.items.length} tanesini yanıtladın.${a.end ? (a.end > Date.now() ? ` Kalan süre ${Math.ceil((a.end - Date.now()) / 60000)} dakika.` : ' Süresi doldu; sonucunu görebilirsin.') : ''}</p><div class="row"><button class="btn primary" data-resume>${a.end && a.end <= Date.now() ? 'Sonucu gör' : 'Sınava devam et'}</button><button class="btn quiet" data-drop>Bırak</button></div></div></section>` : '';
export function wireResume(m, redraw) {
  const r = m.querySelector('[data-resume]'), d = m.querySelector('[data-drop]');
  if (r) r.onclick = () => go('sinav', { resume: true });
  if (d) d.onclick = async () => { await delKV('activeExam'); toast('Yarım kalan sınav bırakıldı. Çözdüğün sorular ustalığına işlenmişti.'); redraw(); };
}
const usable = q => q && q.t;

register('sinav-sec', async (out) => {
  out.title = 'Sınavlar';
  const ex = await loadExams();
  const half = await activeExam(), nWrong = liveQs(ctx.wrongList).length, nMis = liveQs(ctx.misList).length;
  const sems = [1, 2, 3, 4, 5, 6, 7, 8].filter(s => Object.values(ctx.courses).some(c => courseSem(c) === s && c.nt));
  const row = (mode, params, title, sub) => `<li>${link('sinav', { mode, ...params }, `<span class="grow"><span class="t">${title}</span><span class="s">${sub}</span></span>${icon('chev')}`)}</li>`;
  const req = Object.values(ctx.courses).filter(c => c.nt && c.kind === 'zorunlu');
  const bySem = sems.map(s => [s, req.filter(c => courseSem(c) === s).sort((a, b) => a.title.localeCompare(b.title, 'tr'))]).filter(([, l]) => l.length);
  out.body = `<section class="hero read"><h1>Neyi gerçekten bildiğini gör.</h1><p class="lead">Her soruda eminliğini de seçersin. Sonuçta yalnız puan değil, zayıf konular ve sıradaki adımlar çıkar.</p></section>
  ${resumeHTML(half)}
  <section class="sect"><h2 class="sub">Sınava hazırlık</h2><ul class="list">
    ${row('oabt', {}, esc(ex.oabt.title), `${ex.oabt.n} soru · ${ex.oabt.minutes} dakika · ${ex.oabt.year} dağılımı · boş bırakabilirsin`)}
    ${ex.ags.map(a => row(a.id, {}, esc(a.title), `20 soruluk çalışma seti · sınavdaki payı %${String(a.pct).replace('.', ',')}`)).join('')}
    <li>${link('osym', {}, `<span class="grow"><span class="t">ÖSYM soruları</span><span class="s">Gerçek sorularla dene, cevaplarını gir</span></span>${icon('chev')}`)}</li>
    <li>${link('provalar', {}, `<span class="grow"><span class="t">Prova sonuçların</span><span class="s">Netlerinin zaman içindeki değişimi ve zayıf bölümler</span></span>${icon('chev')}`)}</li>
  </ul><p class="small muted">${esc(ex.oabt.note)}</p></section>
  <section class="sect"><h2 class="sub">Kısa sınavlar</h2><ul class="list">
    ${row('karisik', {}, 'Karışık sınav (10 soru)', 'Açtığın konulardan, her konudan en çok iki soru')}
    ${row('yanlis', {}, 'Yalnız yanlışlarım', nWrong ? plural(nWrong, 'soru') + ' listede' : 'Henüz yanlış yok')}
    ${row('yanilgi', {}, 'Emin olup yanıldıklarım', nMis ? plural(nMis, 'soru') : 'Henüz yok')}
    ${row('surpriz', {}, 'Sürpriz sınav', '5 soru, haftada bir önerilir')}
  </ul></section>
  <section class="sect"><h2 class="sub">Ders sınavları</h2><p class="small muted">Her biri 20 soru. Yarıyılı aç, dersi seç.</p>
    ${bySem.map(([sm, l]) => `<details class="more"><summary>${sm}. yarıyıl (${plural(l.length, 'ders')})</summary><ul class="list">${l.map(c => row('ders', { course: c.id }, esc(c.title), 'Ders sınavı · 20 soru')).join('')}</ul></details>`).join('')}
    <details class="more"><summary>Dönem sonu sınavları</summary><ul class="list">${sems.map(sm => row('donem', { sem: sm }, `${sm}. yarıyıl dönem sonu`, '30 soru, o dönemin dersleri')).join('')}</ul></details>
  </section>`;
  out.after = m => wireResume(m, render);
});

async function buildSet(p) {
  const ex = await loadExams();
  let qs = [], info = '', timer = 0, feedback = true, plan = null, skip = false;
  const fromCourses = async (ids, n) => { for (const id of ids) await loadCourse(id); return pickBalanced(ids.flatMap(id => ctx.cache[id]?.questions || []), n); };
  switch (p.mode) {
    case 'konu': { const t = ctx.topicMeta[p.topic]; const c = await loadCourse(t.c); qs = shuffle(c.questions.filter(q => q.topic === p.topic)); info = topicTitle(p.topic); break; }
    case 'ders': qs = await fromCourses([p.course], 20); info = ctx.courses[p.course]?.title; break;
    case 'donem': { const ids = Object.values(ctx.courses).filter(c => courseSem(c) === +p.sem && c.nt).map(c => c.id); qs = await fromCourses(ids, 30); info = `${p.sem}. yarıyıl`; break; }
    case 'karisik': case 'surpriz': {
      const n = p.mode === 'surpriz' ? 5 : 10;
      let topics = p.course ? (ctx.courses[p.course]?.units || []).flatMap(u => u.topics) : openedTopics();
      if (!topics.length) { const c = ctx.courses.uda || Object.values(ctx.courses).find(c => c.nt); topics = c ? c.units.flatMap(u => u.topics) : []; info = c ? `Henüz konu açmadığın için sorular şu dersten: ${c.title}.` : ''; }
      const cids = [...new Set(topics.map(t => ctx.topicMeta[t].c))];
      for (const c of cids) await loadCourse(c);
      const pool = cids.flatMap(c => ctx.cache[c].questions).filter(q => topics.includes(q.topic));
      // her konudan en çok 2 soru, karışık
      const by = {}; for (const q of shuffle(pool)) { (by[q.topic] = by[q.topic] || []).push(q); }
      const lists = Object.values(by).map(l => l.slice(0, 2)); const flat = [];
      while (lists.some(l => l.length)) for (const l of shuffle(lists)) if (l.length) flat.push(l.shift());
      qs = flat.slice(0, n); break;
    }
    case 'yanlis': qs = (await Promise.all(liveQs(ctx.wrongList).slice(-40).map(getQuestion))).filter(usable); qs = shuffle(qs).slice(0, 20); break;
    case 'yanilgi': qs = (await Promise.all(liveQs(ctx.misList).map(getQuestion))).filter(usable).slice(0, 20); break;
    case 'oabt': {
      await loadAllCourses();
      const w = ctx.settings.oabtWeights || {};
      // Teşhir sınırı: son iki provada gelen sorular, havuz yetiyorsa bu provaya alınmaz.
      const seen = recentRunQuestions(ctx.attempts, 2);
      const reused = [];
      const parts = ex.oabt.parts.map(pt => {
        const pct = w[pt.name] ?? pt.pct;
        const all = pt.courses.flatMap(c => ctx.cache[c]?.questions || []).filter(q => q.t !== 'match' && q.t !== 'order');
        const want = Math.ceil(ex.oabt.n * pct / 100);
        const fresh = all.filter(q => !seen.has(q.id));
        if (fresh.length < want && all.length > fresh.length) reused.push(pt.name);
        return { name: pt.name, pct, pool: fresh.length >= want ? fresh : all };
      });
      const r = buildWeighted(parts, ex.oabt.n);
      qs = r.questions; plan = r; timer = ex.oabt.minutes * 60; feedback = false;
      info = [r.missing.length ? `Henüz sorusu olmayan bölümler (${r.missing.join(', ')}) diğer bölümlere oranla dağıtıldı.` : '',
        reused.length ? `Şu bölümlerin sorularının çoğunu son provalarda gördün; puanın biraz şişkin olabilir: ${reused.join(', ')}.` : ''].filter(Boolean).join(' ');
      skip = true;
      break;
    }
    case 'ags-eb': case 'ags-mev': {
      const a = ex.ags.find(x => x.id === p.mode);
      qs = await fromCourses(a.courses.filter(c => ctx.courses[c]?.nt), 20); info = a.gap; break;
    }
  }
  return { qs, info, timer, feedback, plan, skip };
}

/** Yarım kalan sınavı kayıttan kurar */
async function restoreSet(a) {
  const qs = await Promise.all(a.qids.map(getQuestion));
  const by = Object.fromEntries(qs.filter(Boolean).map(q => [q.id, q]));
  const items = a.items.filter(x => by[x.id]).map(({ id, ...x }) => ({ q: by[id], ...x }));
  const doneIds = new Set(a.items.map(x => x.id));
  const rest = qs.filter(q => q && !doneIds.has(q.id));
  return { ...a.set, qs: [...items.map(x => x.q), ...rest], items, end: a.end, run: a.run };
}

register('sinav', async (out, p) => {
  const half = p.resume ? await activeExam() : null;
  if (p.resume && half) p = half.params;
  out.title = MODES[p.mode] || 'Sınav';
  out.body = `<div class="read" id="ex">${'<div class="skel"></div>'.repeat(3)}</div>`;
  out.after = async m => {
    const box = m.querySelector('#ex');
    const set = half ? await restoreSet(half) : p.mode ? await buildSet(p) : { qs: [] };
    if (!m.isConnected) return; // yüklenirken ekrandan çıkıldı: sayaç ve çıkış onayı kurulmaz
    if (!set.qs.length) {
      box.innerHTML = `<div class="state">${icon('info')}<h3>Bu sınav için soru yok</h3><p>${p.mode === 'yanlis' ? 'Yanlış yaptığın soru kalmadı.' : p.mode === 'yanilgi' ? 'Emin olup yanıldığın bir soru yok.' : 'Seçtiğin kapsamda soru bulunamadı.'}</p><button class="btn" data-act="back">Geri dön</button></div>`;
      return;
    }
    const items = set.items || [];
    const run = set.run || Date.now();
    let finished = false;
    let i = items.length, iv = null;
    const end = set.timer ? set.end || Date.now() + set.timer * 1000 : 0;
    const { qs, info, timer, feedback, skip, plan } = set;
    const keep = () => putKV('activeExam', { params: p, run, at: Date.now(), end, qids: qs.map(q => q.id), items: items.map(({ q, ...x }) => ({ id: q.id, ...x })), set: { info, timer, feedback, skip, plan: plan && { plan: plan.plan } } });
    const drop = () => delKV('activeExam');
    setLeaveGuard(async () => {
      if (!finished && items.length && i < qs.length) {
        const ok = await confirmBox('Yarıda çıkarsan sonuç analizi çıkmaz. Çözdüğün sorular ustalığına işlendi.', 'Çık', 'Sınava dön', { title: 'Sınavdan çıkılsın mı?' });
        if (!ok) return false;
        if (!finished) drop();
      } else if (!finished && !items.length) drop();
      clearInterval(iv); return true;
    });
    const intro = `${info ? `<p class="small muted">${esc(info)}</p>` : ''}${timer ? `<p class="small muted">Süre: ${Math.round(timer / 60)} dakika. Cevaplar sınav bitince gösterilir.${skip ? ' Gerçek sınavdaki gibi 4 yanlış 1 doğruyu götürür; emin değilsen "Boş bırak" diyebilirsin.' : ''}</p>` : ''}`;
    const clock = () => { const left = Math.max(0, Math.round((end - Date.now()) / 1000)); return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; };
    const head = () => `<div class="row" style="margin-bottom:var(--s-3)"><span class="small muted">${esc(MODES[p.mode])}</span><span class="spacer"></span>${timer ? `<span class="tag" id="tm" aria-live="off">${icon('clock')} <span>${clock()}</span></span>` : ''}</div><div class="bar" style="margin-bottom:var(--s-4)"><i style="width:${i / qs.length * 100}%"></i></div>`;
    if (timer) iv = setInterval(() => { if (!m.isConnected) { clearInterval(iv); return; } const t = box.querySelector('#tm span'); if (t) t.textContent = clock(); if (Date.now() >= end) { clearInterval(iv); finish(); } }, 1000);
    const step = () => {
      if (finished || !m.isConnected) return;
      if (i >= qs.length) { finish(); return; }
      const q = qs[i];
      box.innerHTML = (i === 0 ? intro : '') + head() + '<div id="q"></div>' + (skip ? '<div class="row" style="margin-top:var(--s-3)"><button class="btn quiet" id="skipq">Boş bırak</button></div>' : '');
      const pg = document.querySelector('#screen-title'); if (pg) pg.textContent = `${MODES[p.mode]} · ${i + 1} / ${qs.length}`;
      window.scrollTo(0, 0);
      const t0 = Date.now();
      let mounted = null;
      const sk = box.querySelector('#skipq');
      if (sk) sk.onclick = async () => { sk.disabled = true; items.push({ q, answer: null, correct: false, partial: 0, conf: null, ms: Date.now() - t0, skip: true, ...(mounted?.ord ? { ord: mounted.ord } : {}) }); await keep(); i++; step(); };
      mounted = mountQuestion(box.querySelector('#q'), q, {
        number: i + 1, total: qs.length, feedback, topicLink: feedback,
        submitLabel: feedback ? 'Cevabı kontrol et' : (i + 1 < qs.length ? 'Kaydet ve sonraki' : 'Kaydet ve bitir'),
        onDone: async res => {
          if (sk) sk.remove();
          if (finished) return;
          items.push({ q, ...res });
          await recordAttempt(q, res, res.conf, res.ms, p.mode, { run });
          if (finished) return;
          await keep();
          if (p.mode === 'surpriz' && items.length === 1) await putKV('surprise', { week: isoWeek(new Date()), at: Date.now() });
          if (!feedback) { i++; step(); }
        },
        next: feedback ? once(() => { i++; step(); }) : null, nextLabel: i + 1 < qs.length ? 'Sonraki soru' : 'Sonucu gör',
      });
    };
    async function finish() {
      if (finished) return; finished = true; clearInterval(iv); closeSheet(); setLeaveGuard(null);
      const r = analyze(items, topicTitle);
      const hist = await getKV('examHistory', { list: [] });
      hist.list.push({ mode: p.mode, at: Date.now(), n: items.length, right: r.right, total: qs.length, ...(p.mode === 'oabt' ? { net: r.net } : {}) });
      await putKV('examHistory', { list: hist.list.slice(-100) });
      await drop();
      go('sinav-sonuc', { mode: p.mode, r, items: items.map(x => ({ id: x.q.id, answer: x.answer, correct: x.correct, conf: x.conf, ...(x.ord ? { ord: x.ord } : {}), ...(x.skip ? { skip: true } : {}) })), total: qs.length, plan: plan && plan.plan }, { replace: true });
    }
    if (timer && Date.now() >= end) { finish(); return; }
    if (timer) await keep();
    step();
  };
});
/** Yalnız ilk çağrıda çalışır (çift dokunuş) */
function once(f) { let used = false; return () => { if (used) return; used = true; f(); }; }

register('sinav-sonuc', async (out, p) => {
  out.title = 'Sonuç';
  const r = p.r;
  const qs = await Promise.all(p.items.map(x => getQuestion(x.id)));
  const wrong = p.items.map((x, i) => ({ ...x, q: qs[i] })).filter(x => !x.correct && x.q);
  const skipped = p.items.filter(x => x.skip).length;
  const unanswered = p.total - p.items.length;
  const fmt = n => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  const net = r.net ?? (r.right - (p.items.length - r.right - skipped) / 4);
  const netLine = p.mode === 'oabt' ? `Net: ${fmt(net)} (4 yanlış 1 doğruyu götürür${skipped ? `; ${skipped} soruyu boş bıraktın, boşlar netten düşmez` : ''}). ` : '';
  const stratLine = p.mode === 'oabt' && r.netIfSkipUnsure != null ? `<p class="small">"Emin değilim" deyip yanlış yaptığın ${r.unsureWrong} soruyu boş bıraksaydın netin ${fmt(r.netIfSkipUnsure)} olurdu.${r.netIfSkipUnsure > net ? ' Emin olmadığında boş bırakmak sana kazandırıyor.' : ''}</p>` : '';
  out.body = `<section class="hero read"><p class="eyebrow">${esc(MODES[p.mode] || '')}</p><h1>${r.right} / ${p.total} doğru</h1>
    <p class="lead">${netLine}${unanswered ? `${unanswered} soru süre bittiği için cevapsız kaldı. ` : ''}${r.misconceptions.length ? `${r.misconceptions.length} soruda emin olup yanıldın; bu sorular yarından itibaren planında yeniden sorulacak.` : 'Emin olup yanıldığın soru yok.'}</p>${stratLine}</section>
  <section class="sect"><h2>Sıradaki ${r.next.length === 1 ? 'adım' : r.next.length + ' adım'}</h2><ol class="vsteps">${r.next.map(n => `<li>${esc(n.text)}${n.topic ? ` ${link('konu', { id: n.topic }, 'Konuyu aç', 'btn quiet sm')}` : ''}</li>`).join('')}</ol></section>
  <section class="sect"><h2>Konulara göre</h2><ul class="list">${r.topics.map(t => `<li>${link('konu', { id: t.topic }, `<span class="grow"><span class="t">${esc(t.title)}</span><span class="s">${t.ok} / ${t.n} doğru${t.mis ? ` · ${t.mis} soruda emin olup yanıldın` : ''}</span></span>${icon('chev')}`)}</li>`).join('')}</ul></section>
  ${p.plan ? `<section class="sect"><h3>Bölüm dağılımı</h3><div class="scroll" tabindex="0" role="group" aria-label="Bölüm dağılımı"><table class="vtable"><thead><tr><th>Bölüm</th><th>Soru</th></tr></thead><tbody>${p.plan.map(x => `<tr><td>${esc(x.name)}</td><td>${x.n}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  ${wrong.length ? `<section class="sect"><h2>${skipped ? 'Yanlış yaptığın ve boş bıraktığın sorular' : 'Yanlış yaptığın sorular'}</h2><p class="muted small">Her sorunun altında senin cevabın, doğru cevap ve nedeni var. Açmak için soruya dokun.</p>${wrong.map((x, k) => {
    const q = x.q;
    return `<details class="wrongq"><summary><span class="wn" aria-hidden="true">${k + 1}</span><span class="grow">${esc(q.stem.slice(0, 140))}${q.stem.length > 140 ? '…' : ''}</span>${x.skip ? '<span class="tag">Boş</span>' : x.conf === 'sure' ? '<span class="tag">Emin olduğun soru</span>' : ''}</summary>
      ${reviewHTML(q, x.answer, x.conf, { stem: q.stem.length > 140, ord: x.ord })}</details>`;
  }).join('')}</section>` : ''}
  <section class="sect"><div class="row"><button class="btn primary" data-tab="bugun">Bugün ekranına dön</button>${wrong.some(x => !x.skip) ? link('sinav', { mode: 'yanlis' }, 'Yanlışlarımı yeniden çöz', 'btn') : ''}${p.mode === 'oabt' ? link('provalar', {}, 'Prova sonuçların', 'btn') : ''}</div></section>`;
});

// ---- Seviye belirleme: ders başına farklı konulardan 2 soru (ilk soruda emin olup yanılırsa 1), eminlik ile 4 grup.
// "Biliyor" kararı en az iki doğru ve emin yanıt ister; yalnız yoklanan konular bitmiş sayılır,
// dersin öbür konuları "atlanabilir" işaretlenir ve ilk haftalarda birer soruyla yoklanır.
register('seviye', async (out) => {
  out.title = 'Seviye belirleme';
  out.body = `<div class="read" id="pl">${'<div class="skel"></div>'.repeat(3)}</div>`;
  out.after = async m => {
    const box = m.querySelector('#pl');
    await loadAllCourses();
    const courses = Object.values(ctx.courses).filter(c => c.nt && c.kind !== 'kitaplik').sort((a, b) => ctx.index.order.indexOf(a.id) - ctx.index.order.indexOf(b.id));
    const okType = q => !['match', 'order'].includes(q.t);
    const pickQ = (cid, easy, avoidTopics) => {
      const all = ctx.cache[cid].questions.filter(okType);
      const fresh = all.filter(q => !avoidTopics.includes(q.topic));
      const base = fresh.length ? fresh : all;
      const pool = base.filter(q => (easy ? q.diff <= 2 : q.diff >= 3));
      const l = pool.length ? pool : base;
      return l.length ? l[Math.floor(Math.random() * l.length)] : ctx.cache[cid].questions.find(q => q.o);
    };
    if (!m.isConnected) return;
    let res = {}, asked = {}, ci = 0, answers = [], ended = false;
    const saved = await getKV('activePlacement', null);
    const keep = () => putKV('activePlacement', { res, asked, ids: courses.map(c => c.id), at: Date.now() });
    const groups = { biliyor: 'Biliyor', unutmus: 'Unutmuş', yanlis: 'Yanlış biliyor', yok: 'Hiç görmemiş' };
    const sureRight = a => a.correct && a.conf === 'sure';
    const classify = list => {
      if (list.some(a => a.conf === 'sure' && !a.correct)) return 'yanlis';
      if (list.length >= 2 && list.every(sureRight)) return 'biliyor';
      if (list.every(a => !a.correct)) return 'yok';
      return 'unutmus';
    };
    const ask = () => {
      while (ci < courses.length && res[courses[ci].id]) ci++; // kaldığı yerden sürdürürken yoklanmış dersler geçilir
      if (ci >= courses.length) { finish(); return; }
      const c = courses[ci];
      const first = answers[0];
      const q = pickQ(c.id, first ? !first.correct : false, answers.map(a => a.topic));
      box.innerHTML = `<div class="row small muted" style="margin-bottom:var(--s-2)"><span>${ci + 1} / ${courses.length} ders · ${answers.length + 1}. soru</span><span class="spacer"></span><button class="btn quiet sm" id="stop">Burada bitir</button></div>
        <div class="bar" style="margin-bottom:var(--s-4)"><i style="width:${ci / courses.length * 100}%"></i></div>
        <p class="eyebrow">${esc(c.title)}</p><div id="q"></div>
        <div class="row" style="margin-top:var(--s-3)"><button class="btn quiet" id="nev">Bu dersi hiç görmedim</button></div>`;
      box.querySelector('#stop').onclick = finish;
      const nextCourse = async g => { res[c.id] = g; asked[c.id] = answers; ci++; answers = []; await keep(); if (m.isConnected) ask(); };
      box.querySelector('#nev').onclick = once(() => nextCourse('yok'));
      mountQuestion(box.querySelector('#q'), q, {
        feedback: false, topicLink: false, submitLabel: 'Kaydet ve devam',
        onDone: async r => {
          await recordAttempt(q, r, r.conf, r.ms, 'seviye');
          if (ended || !m.isConnected) return;
          answers.push({ correct: r.correct, conf: r.conf, topic: q.topic });
          const done = answers.length >= 2 || (r.conf === 'sure' && !r.correct);
          if (!done) { ask(); return; }
          nextCourse(classify(answers));
        },
      });
    };
    async function finish() {
      if (ended) return; ended = true;
      const now = Date.now();
      const probes = [];
      let day = 1;
      for (const [cid, g] of Object.entries(res)) {
        if (!ctx.courses[cid]) { delete res[cid]; continue; }
        const topics = ctx.courses[cid].units.flatMap(u => u.topics);
        const checked = (asked[cid] || []).filter(sureRight).map(a => a.topic);
        for (const t of topics) {
          if (g === 'biliyor' && checked.includes(t)) { await introduceCards(t, 3); await setTopicState(t, { status: 'done', placement: g, doneAt: now }); }
          else if (g === 'biliyor') {
            // yoklanmayan konu: yeni konu sırasında sona kalır; ilk haftalarda bir soruyla yoklanır, yanlışsa sıraya döner
            await setTopicState(t, { status: tstate(t).status, placement: g });
            const pool = (ctx.cache[cid].questions || []).filter(q => q.topic === t && okType(q));
            if (pool.length) probes.push({ q: pool[Math.floor(Math.random() * pool.length)].id, day: 1 + (day++ % 21) });
          }
          else if (g === 'unutmus') { await introduceCards(t); const st = tstate(t).status; await setTopicState(t, { status: st === 'new' ? 'started' : st, placement: g }); } // biten konu bitmiş kalır
          else await setTopicState(t, { status: tstate(t).status, placement: g });
        }
      }
      if (probes.length) await scheduleQuestions(probes);
      await saveSettings({ onboarded: true, onboardedAt: now });
      await putKV('placement', { at: now, res });
      await delKV('activePlacement');
      if (!m.isConnected) return;
      const count = k => Object.values(res).filter(x => x === k).length;
      const desc = { biliyor: 'Yoklanan konular bitti sayıldı, kartları uzun aralıkla tekrarda. Öbür konular sona kaldı; ilk üç haftada birer soruyla yoklanacak.', unutmus: 'Kartları yarından başlayarak tekrara alındı.', yanlis: 'Konular sırası gelince baştan öğretilecek; emin olup yanıldığın soru yarın yeniden sorulacak.', yok: 'Yeni konu olarak sırayla açılacak.' };
      box.innerHTML = `<h1>Seviye belirleme bitti</h1><p class="lead">${Object.keys(res).length} dersi yokladın. Plan buna göre kuruldu.</p>
        <ul class="list">${Object.entries(groups).map(([k, l]) => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${l}</span><span class="s">${desc[k]}</span></span><span class="tag">${count(k)} ders</span></div></li>`).join('')}</ul>
        <ul style="margin-top:var(--s-4)">${Object.entries(res).map(([cid, g]) => `<li>${esc(ctx.courses[cid].title)}: <b>${groups[g]}</b></li>`).join('')}</ul>
        <button class="btn primary big" data-tab="bugun" style="margin-top:var(--s-4)">Bugünün planına geç</button>`;
    }
    const n0 = saved ? Object.keys(saved.res || {}).filter(id => ctx.courses[id]).length : 0;
    box.innerHTML = `<h1>Kısa bir yoklama</h1><p class="lead">Her dersten en çok iki soru. Cevabı verirken ne kadar emin olduğunu seç; emin değilsen "Emin değilim" de. Bir dersi "biliyor" saymak için iki sorunun da doğru ve emin olması gerekir. Sonuçta her ders dört gruptan birine girer: biliyor, unutmuş, yanlış biliyor, hiç görmemiş.</p><p class="small muted">${courses.length} ders var; en önemliler başta. Hepsini bir oturuşta yapman gerekmez: "Burada bitir" dersen plan o ana kadar yoklanan derslere göre kurulur, ekrandan çıkarsan kaldığın yer saklanır.</p>${n0 ? `<button class="btn primary big" id="cont">Kaldığın yerden sürdür (${n0} ders yoklandı)</button><button class="btn big" id="go" style="margin-top:var(--s-3)">Baştan başla</button>` : '<button class="btn primary big" id="go">Başla</button>'}`;
    box.querySelector('#go').onclick = ask;
    const ct = box.querySelector('#cont'); if (ct) ct.onclick = () => { res = saved.res; asked = saved.asked || {}; ask(); };
  };
});
