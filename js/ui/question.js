// Soru bileşeni: "alt şerit" tasarımı (tasarım seçeneği 3).
// Şıklar yerinde kalır. Cevaplayınca yalnız doğru cevap (yeşil, tik) ve yanlışsa senin seçimin (kırmızı, çarpı) renklenir.
// Altta tek bir şerit çıkar: küçük renkli sonuç satırı ("Bildin" / "Yanlış"), mürekkep renginde kısa başlık
// ("Doğru cevap: C"), açıklama, senin seçiminin neden yanlış olduğu ve hep aynı mavi Devam düğmesi.
// Eminlik ayrı bir satır değildir: eşit ağırlıkta "Emin değilim" / "Eminim" düğmeleri cevabı kontrol eder.
import { esc, icon, link, smooth } from './core.js';
import { grade, shuffle } from '../engine/scoring.js';
import { topicTitle } from '../ctx.js';

export const TYPE_LABEL = { mc: 'Çoktan seçmeli', tf: 'Doğru-yanlış', match: 'Eşleştirme', order: 'Sıralama', gap: 'Boşluk doldurma', case: 'Vaka', graph: 'Veri okuma', fix: 'Hata bulma' };
export const BLOOM = ['', 'Hatırlama', 'Anlama', 'Uygulama', 'Çözümleme', 'Değerlendirme', 'Yaratma'];
const KEYS = 'ABCDE';
// Doğru-yanlışta harf yok: şık metni ("Doğru" / "Yanlış") yeterli, yerinde boş daire durur.
const badge = (q, i, ord) => q.t === 'tf' ? '' : letter(ord, i);
let uid = 0;
/**
 * Şıkların ekrandaki sırası: [özgün sıra numaraları]. Her soruluşta karışır; cevap hep özgün numarayla saklanır.
 * Doğru-yanlış, sayı dizisi ve "Yalnız I / I ve II" gibi sırası anlam taşıyan şıklar yerinde kalır.
 */
export function optionOrder(q, rand = Math.random) {
  const id = q.o.map((_, i) => i);
  if (q.t === 'tf' || q.fixed) return id;
  const s = q.o.map(String);
  if (s.every(x => /^[%\d]/.test(x) && x.length < 24) || s.every(x => /^(Yalnız )?[IVX]+\b/.test(x))) return id;
  const pin = i => /^(hepsi|hiçbiri|yukarıdakilerin)\b/i.test(s[i]);
  const mix = shuffle(id.filter(i => !pin(i)), rand);
  return id.map(i => (pin(i) ? i : mix.shift()));
}
const letter = (ord, i) => KEYS[ord ? ord.indexOf(i) : i];
const SR = t => `<span class="sr">${t}</span>`;
// Olumsuz kök: "değildir", "yoktur" gibi sözcükler altı çizili ve kalın; gözden kaçıp ters cevap verilmesin.
const NEG = /(değildir|değil|yoktur|olamaz|beklenmez)/g;
export const stemHTML = stem => esc(stem).replace(NEG, '<u><b>$1</b></u>');

// ---- şıklar (seçim ve sonuç aynı yerde)
function optionsHTML(q, answer, done, ord) {
  return `<div class="opts" role="group" aria-label="Seçenekler">${(ord || q.o.map((_, i) => i)).map(i => {
    const x = q.o[i], right = done && i === q.a, wrong = done && i === answer && i !== q.a, sel = !done && answer === i;
    const cls = right ? ' okk' : wrong ? ' badd' : sel ? ' sel' : '';
    const k = right ? icon('check') : wrong ? icon('x') : esc(badge(q, i, ord));
    const say = right ? SR(answer === i ? 'Doğru cevap, senin seçimin: ' : 'Doğru cevap: ') : wrong ? SR('Senin seçimin, yanlış: ') : badge(q, i, ord) ? SR(esc(badge(q, i, ord)) + '. ') : '';
    return `<button class="opt${cls}${done ? ' lock' : ''}" data-o="${i}" aria-pressed="${answer === i}" ${done ? 'aria-disabled="true"' : ''}><span class="k" aria-hidden="true">${k}</span><span class="grow">${say}${esc(x)}</span></button>`;
  }).join('')}</div>`;
}
function matchHTML(q, answer, done, matchRight, qid) {
  if (!done) return `<div class="match">${q.pairs.map((p, i) => `<div class="m"><label class="f" for="m${i}-${esc(qid)}">${esc(p[0])}</label><select id="m${i}-${esc(qid)}" data-m="${i}"><option value="">Seç</option>${matchRight.map(r => `<option ${answer && answer[i] === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>`).join('')}</div>`;
  return `<div class="opts">${q.pairs.map((p, i) => {
    const got = answer ? answer[i] : '', ok = got === p[1];
    return `<div class="opt lock ${ok ? 'okk' : 'badd'}"><span class="k" aria-hidden="true">${icon(ok ? 'check' : 'x')}</span><span class="grow">${SR(ok ? 'Doğru: ' : 'Yanlış: ')}<b>${esc(p[0])}</b> → ${esc(got || 'boş')}${ok ? '' : `<span class="fixline">Doğrusu: ${esc(p[1])}</span>`}</span></div>`;
  }).join('')}</div>`;
}
/** Yeri doğru olan adımlar: doğru sıradaki konumlarının en uzun artan alt dizisi. Tek adım kayınca yalnız o adım çarpı alır. */
function inPlace(q, state) {
  const pos = state.map(x => q.order.indexOf(x));
  const n = pos.length, len = Array(n).fill(1), prev = Array(n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (pos[j] < pos[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
  let k = len.indexOf(Math.max(...len)); const keep = new Set();
  while (k >= 0) { keep.add(k); k = prev[k]; }
  return keep;
}
function orderHTML(q, state, done) {
  const keep = done ? inPlace(q, state) : null;
  return `<ol class="ord">${state.map((x, i) => {
    if (!done) return `<li><span class="k">${i + 1}</span><span class="grow">${esc(x)}</span><button class="iconbtn" data-up="${i}" aria-label="${esc(x)}: yukarı taşı" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button><button class="iconbtn" data-down="${i}" aria-label="${esc(x)}: aşağı taşı" ${i === state.length - 1 ? 'disabled' : ''}>${icon('down')}</button></li>`;
    const ok = keep.has(i);
    return `<li class="${ok ? 'okk' : 'badd'}"><span class="k" aria-hidden="true">${icon(ok ? 'check' : 'x')}</span><span class="grow">${SR(ok ? 'Doğru yerde: ' : 'Yanlış yerde: ')}${esc(x)}</span></li>`;
  }).join('')}</ol>`;
}

// ---- alt şerit
function stripHTML(q, answer, res, o = {}) {
  const ok = res.correct;
  const id = 'sv' + (++uid);
  const isTF = q.t === 'tf';
  const opts = Array.isArray(q.o) && q.t !== 'match' && q.t !== 'order';
  // Sonuç (renkli, küçük) ile cevap (mürekkep, başlık) ayrı kelimelerle söylenir; "Doğru" kelimesi iki iş görmez.
  const verdict = ok ? 'Bildin' : q.t === 'order' ? 'Sıra yanlış' : q.t === 'match' ? 'Eşleşmelerde hata var' : 'Yanlış';
  let h = '', ans = '';
  if (isTF) h = q.a === 0 ? 'Bu ifade doğru.' : 'Bu ifade yanlış.';
  else if (!ok && q.t === 'match') h = `${q.pairs.filter((p, i) => answer && answer[i] === p[1]).length} / ${q.pairs.length} eşleşme doğru`;
  else if (!ok && q.t === 'order') h = 'Doğru sıra şöyle:';
  else if (!ok && opts) {
    const txt = String(q.o[q.a]);
    if (txt.length <= 60) h = `Doğru cevap: ${letter(o.ord, q.a)}) ${txt}`;
    else { h = `Doğru cevap: ${letter(o.ord, q.a)}`; ans = txt; }
  }
  // Doğru ama emin değilse: motor soruyu (ve bağlı kartı) yarına koyar; bunu tek satırla söyle.
  const unsureOk = ok && o.conf && res.conf && res.conf !== 'sure' && !o.review;
  const tone = ok ? 'ok' : 'bad';
  const ord = q.t === 'order' && !ok ? `<ol class="sorder">${q.order.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '';
  const expl = q.e ? (isTF ? String(q.e).replace(/^(Doğru|Yanlış)[.!]\s*/, '') : q.e) : '';
  const mine = !ok && opts && typeof answer === 'number' && q.w && q.w[answer] ? q.w[answer] : '';
  const mineLabel = isTF ? `"${esc(q.o[answer])}" dedin` : `Senin seçimin (${letter(o.ord, answer)})`;
  const others = opts && q.w ? (o.ord || q.o.map((_, i) => i)).map(i => i !== answer && q.w[i] ? `<li><b>${isTF ? esc(q.o[i]) : letter(o.ord, i)}.</b> ${esc(q.w[i])}</li>` : '').join('') : '';
  const reasons = others && !isTF ? `<details class="swhy"><summary>Diğer şıklar neden yanlış</summary><ul>${others}</ul></details>` : '';
  const extra = o.review ? `<div class="sfoot">${q.src ? `<span>Kaynak: ${esc(q.src)}</span>` : ''}${q.topic ? link('konu', { id: q.topic }, `${icon('book')} ${esc(topicTitle(q.topic))}`, 'btn quiet sm') : ''}</div>` : '';
  return `<div class="strip ${tone} feedback" role="${o.review ? 'group' : 'region'}" aria-labelledby="${id}">`
    + `<p class="verdict" id="${id}">${icon(ok ? 'check' : 'x')}<span>${verdict}</span></p>`
    + (h ? `<div class="sh">${esc(h)}</div>` : '') + ord
    + (unsureOk ? `<p class="unsureok">Doğru, ama emin değildin. Bu soru yarın yeniden gelecek.</p>` : '')
    + (ans ? `<p><b>${esc(ans)}</b></p>` : '')
    + (expl ? `<p>${esc(expl)}</p>` : '')
    + (mine ? `<p class="mywhy"><b>${mineLabel}:</b> ${esc(mine)}</p>` : '')
    + reasons + extra
    + (o.next ? `<button class="btn go" data-next>${esc(o.nextLabel || 'Devam')}</button>` : '') + `</div>`;
}

/** Şeridin altında, sakin bir bağlantı: sorudaki hatayı bildir */
const reportHTML = q => q.topic ? `<p class="rep"><button class="lnk" data-report="${esc(q.id)}">Bu soruda hata var</button></p>` : '';

/** Cevaplanmış sorunun görünümü (sınav sonucu). */
export function reviewHTML(q, answer, conf, o = {}) {
  const res = grade(q, answer);
  const body = q.t === 'match' ? matchHTML(q, answer, true) : q.t === 'order' ? orderHTML(q, answer || [], true) : optionsHTML(q, typeof answer === 'number' ? answer : null, true, o.ord);
  return `<div class="qreview">${o.stem === false ? '' : `<div class="qstem">${stemHTML(q.stem)}</div>`}${body}${stripHTML(q, answer, res, { review: true, ord: o.ord })}${reportHTML(q)}</div>`;
}

/**
 * el: kapsayıcı; q: soru; o: {feedback:true, conf:true, onDone(res), number, total, submitLabel, next, nextLabel}
 */
export function mountQuestion(el, q, o = {}) {
  const opt = { feedback: true, conf: true, ...o };
  const t0 = Date.now();
  let answer = null, conf = null, done = false, result = null;
  let matchRight = null, orderState = null;
  const ord = Array.isArray(q.o) ? (opt.shuffle === false ? q.o.map((_, i) => i) : optionOrder(q)) : undefined;
  opt.ord = ord;
  if (q.t === 'match') matchRight = shuffle([...new Set(q.pairs.map(p => p[1]))]);
  if (q.t === 'order') { orderState = shuffle(q.order); if (orderState.join() === q.order.join() && q.order.length > 1) orderState.reverse(); answer = [...orderState]; }

  const head = `<div class="qmeta small muted">${opt.number ? `<span>Soru ${opt.number}${opt.total ? ' / ' + opt.total : ''}</span>` : `<span>${TYPE_LABEL[q.t] || 'Soru'}</span>`}</div>`;
  const ready = () => answer !== null && (q.t !== 'match' || answer.every(Boolean));

  function actions() {
    if (done) return '';
    const dis = ready() ? '' : 'disabled';
    const hint = q.t === 'order' ? 'Sıraladıktan sonra' : q.t === 'match' ? 'Hepsini eşleştirdikten sonra' : 'Bir şık seçtikten sonra';
    // İki seçenek eşit ağırlıkta: ölçülen şey eminliğin, düğmenin vurgusu seçimi etkilemesin.
    if (opt.conf) return `<div class="acts"><button class="btn conf" data-submit data-conf="unsure" ${dis}>Emin değilim</button><button class="btn conf" data-submit data-conf="sure" ${dis}>Eminim</button></div><p class="small muted acthint">${ready() ? (opt.feedback ? 'Cevabı kontrol etmek için ne kadar emin olduğunu seç.' : 'Ne kadar emin olduğunu seçince cevabın kaydedilir.') : hint + ' ne kadar emin olduğunu seç.'}</p>`;
    return `<div class="acts"><button class="btn primary" data-submit ${dis}>${esc(opt.submitLabel || 'Cevabı kontrol et')}</button></div>`;
  }

  function draw() {
    const showRes = done && opt.feedback;
    const body = q.t === 'match' ? matchHTML(q, answer, showRes, matchRight, q.id) : q.t === 'order' ? orderHTML(q, orderState, showRes) : optionsHTML(q, answer, showRes, ord);
    el.innerHTML = `${head}<div class="qstem">${stemHTML(q.stem)}</div>${q.t === 'order' && !done ? '<p class="small muted qhint">Okları kullanarak adımları doğru sıraya koy.</p>' : q.t === 'match' && !done ? '<p class="small muted qhint">Her kavramın karşısından eşini seç.</p>' : ''}${body}${showRes ? stripHTML(q, answer, result, opt) + reportHTML(q) : actions()}`;
    el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { if (done) return; answer = +b.dataset.o; draw(); el.querySelector(`[data-o="${answer}"]`)?.focus(); });
    el.querySelectorAll('[data-m]').forEach(s => s.onchange = () => { answer = answer || q.pairs.map(() => ''); answer[+s.dataset.m] = s.value; draw(); el.querySelector(`[data-m="${s.dataset.m}"]`)?.focus(); });
    el.querySelectorAll('[data-up],[data-down]').forEach(b => b.onclick = () => {
      const i = +(b.dataset.up ?? b.dataset.down), j = b.dataset.up !== undefined ? i - 1 : i + 1;
      [orderState[i], orderState[j]] = [orderState[j], orderState[i]]; answer = [...orderState]; draw();
      el.querySelector(`[data-${b.dataset.up !== undefined ? 'up' : 'down'}="${j}"]`)?.focus();
    });
    el.querySelectorAll('[data-submit]').forEach(b => b.onclick = () => submit(b.dataset.conf || null));
    const nb = el.querySelector('[data-next]');
    if (nb) nb.onclick = () => opt.next();
  }
  function submit(c) {
    if (!ready() || done) return;
    conf = opt.conf ? (c || 'unsure') : 'unsure';
    done = true;
    result = { ...grade(q, answer), answer, conf, ms: Date.now() - t0, ...(ord ? { ord } : {}) };
    draw();
    const s = el.querySelector('.strip');
    if (s) { s.setAttribute('tabindex', '-1'); s.scrollIntoView?.({ block: 'nearest', behavior: smooth() }); s.focus?.({ preventScroll: true }); }
    opt.onDone && opt.onDone(result);
  }
  draw();
  return { submit, ord };
}
