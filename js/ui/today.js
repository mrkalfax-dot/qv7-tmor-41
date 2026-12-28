// Bugün ekranı ve plan oturumu.
import { register, esc, icon, go, seg, onSeg, link, render } from './core.js';
import { ctx, saveSettings, dueCards, misTopics, topicTitle, tstate, getKV, putKV, lastBackupDays, loadTopic, getQuestion, addedToday, planExtras, daysToExam, reviewRoom, trackTopics, isHidden, sameDay, liveQs, recordAttempt } from '../ctx.js';
import { planToday, nextNewTopic, examPace } from '../engine/planner.js';
import { plural } from '../lib/tr.js';
import { mountQuestion } from './question.js';
import { activeExam, resumeHTML, wireResume } from './exam.js';
import { weekInvite } from './extra.js';
import { cloud, cloudOK } from '../data/cloud.js';

export const session = { plan: null, i: 0 };

export function nextStepButton() {
  if (!session.plan) return '';
  const n = session.plan.steps.length, left = n - session.i - 1;
  return `<div class="panel soft" style="margin-top:var(--s-6)"><p class="small muted" style="margin:0 0 var(--s-2)">Plan: adım ${session.i + 1} / ${n} tamam.</p><button class="btn primary big" data-plan-next>${left ? 'Sonraki adıma geç' : 'Planı bitir'}</button></div>`;
}
/** Plan adımındaysan üst çubukta "Plan 1 / 3" yazısı */
export function planProg(p) {
  return p && p.plan && session.plan ? `Plan ${session.i + 1} / ${session.plan.steps.length}` : '';
}
export function wirePlanNext(main) {
  const b = main.querySelector('[data-plan-next]');
  if (b) b.onclick = () => { b.onclick = null; advance(); }; // çift dokunuş adım atlatmasın
}
export function advance() {
  session.i++;
  runStep();
}
function runStep() {
  const p = session.plan;
  if (!p || session.i >= p.steps.length) {
    const n = p ? p.steps.length : 0;
    session.plan = null;
    putKV('lastPlan', { at: Date.now(), steps: n });
    go('planbitti', { n }, { replace: true });
    return;
  }
  const s = p.steps[session.i];
  const opts = { replace: session.i > 0 };
  if (s.kind === 'review') go('tekrar-oturum', { ids: s.cards, plan: true }, opts);
  else if (s.kind === 'topic') go('konu', { id: s.topic, depth: s.depth, plan: true }, opts);
  else if (s.kind === 'reteach') go('konu', { id: s.topic, depth: 'ogret', plan: true, reteach: true }, opts);
  else if (s.kind === 'question') go('tek-soru', { id: s.q, plan: true, why: s.why }, opts);
}

async function buildPlan(minutes) {
  const due = dueCards();
  const courses = ctx.courses;
  const order = ctx.index.order.filter(c => ctx.courses[c] && !(ctx.settings.hidden || []).includes(c));
  const prereq = Object.fromEntries(Object.entries(ctx.topicMeta).map(([k, m]) => [k, m.prereq || []]));
  const nt = nextNewTopic(order, courses, ctx.topicState, { prereq, prefer: [...(await getKV('oncelik', { ids: [] })).ids, ...trackTopics()] });
  // uygulama sorusu: açılmış konulardan, düzeyi uygulama ve üstü, son 3 günde sorulmamış
  const opened = Object.values(ctx.topicState).filter(t => t.status !== 'new' && ctx.topicMeta[t.id] && !isHidden(ctx.topicMeta[t.id].c)).map(t => t.id);
  let appQ = null;
  if (opened.length) {
    const recent = new Set(ctx.attempts.filter(a => Date.now() - a.at < 3 * 86400000).map(a => a.q));
    const pick = opened[Math.floor(Math.random() * opened.length)];
    const topic = await loadTopic(pick);
    if (topic) {
      const pool = ctx.cache[topic.course].questions.filter(q => q.topic === pick && q.bloom >= 3 && !recent.has(q.id) && q.t !== 'match' && q.t !== 'order');
      appQ = pool.length ? pool[Math.floor(Math.random() * pool.length)].id : null;
    }
  }
  const capReached = addedToday() >= ctx.settings.newPerDay;
  const plan = planToday({ minutes, dueCards: due, reviewCap: reviewRoom(), nextTopic: capReached ? null : nt, appQuestion: appQ, reteach: misTopics(), ...planExtras() });
  return { ...plan, capReached: capReached && !!nt };
}

const STEP_TEXT = {
  review: s => `${plural(s.cards.length, 'kart')} tekrar`,
  topic: s => `Yeni konu: ${topicTitle(s.topic)} (${s.depth === 'ogret' ? 'tam anlatım' : 'kısa hatırlatma'})`,
  reteach: s => `Yeniden öğren: ${topicTitle(s.topic)}`,
  question: s => s.why === 'reask' ? 'Emin olup yanıldığın bir soru (yeniden)' : s.why === 'due' ? 'Tekrar sorusu' : 'Bir uygulama sorusu',
};

register('bugun', async (out) => {
  out.title = 'Bugün';
  if (!ctx.settings.onboarded) {
    out.title = ''; out.focus = true;
    out.body = `<section class="hero read">
      <p class="eyebrow">Hoş geldin</p>
      <h1>Dört yılı sınıfa hazır olarak yeniden kur.</h1>
      <p class="lead">Önce kısa bir seviye belirleme yapabilirsin. Neyi bildiğini, neyi unuttuğunu ve neyi yanlış bildiğini ayırır; günlük planın buna göre kurulur.</p>
      <div class="stack">
        <button class="btn primary big" data-go="seviye">Seviyemi belirle</button>
        <button class="btn big" id="skip">Şimdilik atla</button>
      </div>
      <p class="small muted" style="margin-top:var(--s-3)">Seviye belirlemede her dersten en çok iki soru gelir; istediğin an bitirebilir, sonra kaldığın yerden sürdürebilirsin. Atlarsan ilk konudan başlarsın. Seviye belirlemeyi istediğin zaman Ayarlar'dan yapabilirsin.</p>
      <p class="small muted" style="margin-top:var(--s-5)">${cloud.phase === 'yok' ? 'İlerlemen yalnız bu cihazda tutulur.' : 'İlerlemen bu cihazda ve kendi Claude hesabında tutulur; başka kimse göremez.'} Uygulamaya gerçek öğrenci adı ya da sağlık bilgisi yazma; not alırken takma ad kullan.</p>
    </section>`;
    out.after = m => { m.querySelector('#skip').onclick = async () => { await saveSettings({ onboarded: true, onboardedAt: Date.now() }); render(); }; };
    return;
  }
  const minutes = ctx.settings.minutes;
  const plan = await buildPlan(minutes);
  const due = dueCards();
  const doneCount = Object.values(ctx.topicState).filter(t => t.status === 'done' && ctx.topicMeta[t.id]).length;
  const last = Object.values(ctx.topicState).filter(t => t.openedAt && ctx.topicMeta[t.id]).sort((a, b) => b.openedAt - a.openedAt)[0];
  const lastPlan = await getKV('lastPlan', null);
  const doneToday = lastPlan && sameDay(lastPlan.at, Date.now());
  const half = await activeExam(), nMis = liveQs(ctx.misList).length;
  const weekKey = isoWeek(new Date());
  const surprise = await getKV('surprise', {});
  const showSurprise = Object.values(ctx.topicState).filter(t => t.status !== 'new' && ctx.topicMeta[t.id]).length >= 3 && surprise.week !== weekKey;
  const bdays = lastBackupDays();
  const invite = await weekInvite();
  const needBackup = !cloudOK() && (ctx.attempts.length > 20 || Object.keys(ctx.cards).length > 20) && (bdays === null || bdays >= ctx.settings.backupEveryDays);
  const [rh, rm] = (ctx.settings.remindAt || '20:00').split(':').map(Number);
  const nowD = new Date();
  const studiedToday = ctx.attempts.some(a => sameDay(a.at, nowD.getTime())) || Object.values(ctx.cards).some(c => c.last && sameDay(c.last, nowD.getTime())) || doneToday;
  const remindNow = ctx.settings.remind && !studiedToday && (nowD.getHours() > rh || (nowD.getHours() === rh && nowD.getMinutes() >= rm));
  const left = daysToExam();
  const remaining = Object.keys(ctx.topicMeta).filter(t => tstate(t).status === 'new').length;
  const pace = left != null && left > 0 ? examPace(remaining, left) : null;
  const paceLine = left === 0 ? 'Sınavın bugün. Başarılar!' : left < 0 && left != null ? 'Girdiğin sınav tarihi geçti; yeni tarihi Ayarlar ekranından yazabilirsin.' : pace ? `Sınava ${left} gün var. ${pace.studyDays ? `Günde bir konuyla kalan konuların yüzde ${pace.onTrackPct} kadarı biter; hepsi için günde ${pace.perDay} konu gerekir.` : 'Yeni konu zamanı geçti.'} Son 21 gün yalnız tekrar ve prova.` : '';
  const mig = ctx.migration && ctx.migration.from === 0 && (ctx.migration.moved.wrong || ctx.migration.moved.settings) && !(await getKV('migShown', null));

  out.body = `
  ${ctx.storageWarning ? `<div class="note warn" role="alert" style="margin-bottom:var(--s-4)">${esc(ctx.storageWarning)}</div>` : ''}
  ${mig ? `<div class="note info" style="margin-bottom:var(--s-4)">Taslak sayfadaki kayıtların taşındı: ${ctx.migration.moved.wrong ? plural(ctx.migration.moved.wrong, 'yanlış soru') + ' "Yalnız yanlışlarım" sınavına' : ''}${ctx.migration.moved.wrong && ctx.migration.moved.settings ? ', ' : ''}${ctx.migration.moved.settings ? 'okuma ayarların Ayarlar ekranına' : ''} eklendi.</div>` : ''}
  ${remindNow ? `<div class="note info" role="status" style="margin-bottom:var(--s-4)">Bugün henüz çalışmadın. Beş dakikalık bir plan bile tekrarlarını takvimde tutar.</div>` : ''}
  ${resumeHTML(half)}
  <section class="hero">
    <p class="eyebrow">${esc(new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
    <h1>${doneToday ? 'Bugünkü planını bitirdin.' : plan.steps.length ? `${minutes} dakikalık planın hazır.` : 'Bekleyen iş yok.'}</h1>
    <div style="margin:var(--s-4) 0">${seg('Süre', [[5, '5 dk'], [15, '15 dk'], [30, '30 dk'], [60, '60 dk']], minutes)}</div>
    ${plan.steps.length ? `<ol class="plan">${plan.steps.map((s, i) => `<li><span class="n">${i + 1}</span><span>${esc(STEP_TEXT[s.kind](s))}</span></li>`).join('')}</ol>
    <button class="btn primary big" id="start">${icon('play')} ${doneToday ? 'Bir plan daha çalış' : 'Bugünün planını başlat'}</button>` :
    `<p class="lead">${plan.capReached ? 'Bugünkü yeni kart sınırına ulaştın ve vadesi gelen tekrar yok; sıradaki konu yarın gelir. İstersen müfredattan' : 'Vadesi gelen tekrar yok ve sıradaki konuların bitti. Müfredattan'} istediğin dersi açabilir ya da karışık sınav çözebilirsin.</p><div class="row"><button class="btn primary" data-tab="mufredat">Müfredata git</button>${link('sinav', { mode: 'karisik' }, 'Karışık sınav', 'btn')}</div>`}
    ${plan.backlog ? `<p class="small muted" style="margin-top:var(--s-3)">Birikmiş tekrarların var; bugün yeni konu yok. Tekrarlar eridikçe yeni konular geri gelir.</p>` : ''}
    ${paceLine ? `<p class="small muted" style="margin-top:var(--s-3)">${esc(paceLine)}</p>` : ''}
    ${plan.deferred ? `<p class="small muted" style="margin-top:var(--s-3)">${plural(plan.deferred, 'tekrar')} sonraki günlere dağıtıldı; hepsini tek günde yığmıyoruz.</p>` : ''}
  </section>
  ${doneCount ? `<section class="sect"><h2 class="sr">Özet</h2><div class="stats">
    <div class="stat"><b>${due.length}</b><span>bekleyen tekrar</span></div>
    <div class="stat"><b>${doneCount}</b><span>bitirilen konu / ${Object.keys(ctx.topicMeta).length}</span></div>
    <div class="stat"><b>${nMis}</b><span>emin olup yanıldığın</span></div>
  </div></section>` : ''}
  ${last ? `<section class="sect"><h2 class="sub">Kaldığın yer</h2><ul class="list"><li>${link('konu', { id: last.id }, `<span class="grow"><span class="t">${esc(topicTitle(last.id))}</span><span class="s">${esc(ctx.courses[ctx.topicMeta[last.id]?.c]?.title || '')}</span></span>${icon('chev')}`)}</li></ul></section>` : ''}
  ${invite}
  ${showSurprise ? `<section class="sect"><div class="panel soft"><h2 class="sub">Haftanın sürpriz sınavı</h2><p>Açtığın konulardan 5 soru. Haftada bir kez gelir; sonucun ustalık puanlarına işler.</p>${link('sinav', { mode: 'surpriz' }, 'Beş soruyu çöz', 'btn primary')}</div></section>` : ''}
  ${needBackup ? `<section class="sect"><div class="note warn"><b>Yedek alma zamanı.</b> ${bdays === null ? 'Henüz hiç yedek almadın.' : `Son yedek ${bdays} gün önce.`} İlerlemen yalnız bu cihazda; telefon değişirse ya da tarayıcı verisi silinirse yedekle geri dönersin. ${link('ayarlar', { focus: 'yedek' }, 'Yedek al', 'btn sm')}</div></section>` : ''}
  <section class="sect"><h2 class="sub">Kısa yollar</h2><ul class="list">
    <li>${link('sinav-sec', {}, `${icon('doc')}<span class="grow"><span class="t">Sınavlar</span><span class="s">Konu, ders, dönem, yanlışlarım, ÖABT provası, ÖSYM soruları</span></span>${icon('chev')}`)}</li>
    <li>${link('dogrulanacak', {}, `${icon('flag')}<span class="grow"><span class="t">Doğrulanacak bilgiler</span><span class="s">Resmî kaynaktan kontrol edilmesi gereken ifadeler</span></span>${icon('chev')}`)}</li>
  </ul></section>`;
  out.after = m => {
    wireResume(m, render);
    onSeg(m, 'Süre', async v => { await saveSettings({ minutes: +v }); render(); });
    const s = m.querySelector('#start');
    if (s) s.onclick = () => {
      s.onclick = null;
      session.plan = plan; session.i = 0;
      runStep();
    };
    if (mig) putKV('migShown', { at: Date.now() });
  };
});

register('planbitti', async (out, p) => {
  out.title = 'Plan bitti';
  const due = reviewRoom() ? dueCards().length : 0, rest = dueCards().length;
  out.body = `<section class="hero read"><h1>Bugünlük bu kadar.</h1>
    <p class="lead">${plural(p.n || 0, 'adım')} tamamlandı. ${due ? `${plural(due, 'tekrar')} hâlâ bekliyor; istersen sürdür.` : rest ? 'Bugünkü tekrar sınırına ulaştın; kalanlar sonraki günlere kaldı.' : 'Bekleyen tekrar kalmadı.'}</p>
    <div class="row">${due ? link('tekrar-oturum', {}, 'Tekrara devam et', 'btn primary') : ''}<button class="btn" data-tab="bugun">Bugün ekranına dön</button></div></section>`;
});

register('tek-soru', async (out, p) => {
  out.title = p.why === 'reask' ? 'Yeniden soru' : p.why === 'due' ? 'Tekrar sorusu' : 'Uygulama sorusu';
  out.prog = planProg(p);
  const q = await getQuestion(p.id);
  if (!q) { out.body = `<p>Soru bulunamadı.</p>${nextStepButton()}`; out.after = wirePlanNext; return; }
  const lead = p.why === 'reask' ? 'Bu soruyu daha önce emin olup yanlış yanıtlamıştın. Şimdi yeniden dene.' : p.why === 'due' ? 'Bu soruyu daha önce gördün; hatırlıyor musun bak.' : '';
  out.body = `${lead ? `<p class="small muted read" style="margin:0 0 var(--s-3)">${lead}</p>` : ''}<div class="read" id="q"></div><div id="nx"></div>`;
  out.after = async m => {
    mountQuestion(m.querySelector('#q'), q, {
      onDone: async res => { await recordAttempt(q, res, res.conf, res.ms, 'plan'); m.querySelector('#nx').innerHTML = p.plan ? nextStepButton() : ''; wirePlanNext(m); },
    });
  };
});

export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return t.getUTCFullYear() + '-' + Math.ceil(((t - y) / 86400000 + 1) / 7);
}
