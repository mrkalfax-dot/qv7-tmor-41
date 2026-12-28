// Ek ekranlar: hata bildirme, haftalık özet, telefon deneme listesi.
import { register, esc, icon, link, render, toast, sheet } from './core.js';
import { ctx, getKV, putKV, topicTitle, liveQs } from '../ctx.js';
import { startOfDay } from '../engine/fsrs.js';
import { plural, fmtDate } from '../lib/tr.js';
import { cloud } from '../data/cloud.js';

const DAY = 86400000;
const num = (n, d = 2) => n.toLocaleString('tr-TR', { maximumFractionDigits: d });
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---- hata bildirme
const KINDS = ['Cevap yanlış', 'Bilgi yanlış ya da eski', 'Yazım ya da anlatım', 'Uygulama hatası'];
/** ref: {q} soru, {topic} konu ya da {where} ekran */
export async function reportError(ref, preset = '') {
  let kind = KINDS[0], text = '';
  const p = sheet(`<p class="small muted">Yazdığın kayıtlarında durur; Gelişimim ekranındaki "Bildirdiğin hatalar" bölümünden topluca iletirsin.</p>
    <fieldset class="rset"><legend class="f">Sorun ne?</legend>${KINDS.map((k, i) => `<label class="check"><input type="radio" name="rk" value="${i}" ${(preset ? k === preset : !i) ? 'checked' : ''}><span>${k}</span></label>`).join('')}</fieldset>
    <label class="f" for="rtx" style="margin-top:var(--s-3)">Ne görüyorsun, doğrusu ne olmalı? (istersen boş bırak)</label><textarea id="rtx" rows="3"></textarea>`,
  [{ label: 'Vazgeç', value: false }, { label: 'Kaydet', value: true, primary: true }], { title: 'Hatayı bildir' });
  if (preset) kind = preset;
  document.querySelectorAll('input[name="rk"]').forEach(r => r.onchange = () => { kind = KINDS[+r.value]; });
  const ta = document.querySelector('#rtx'); if (ta) ta.oninput = () => { text = ta.value; };
  if (!(await p)) return false;
  const { list } = await getKV('hatalar', { list: [] });
  await putKV('hatalar', { list: [...list, { id: newId(), at: Date.now(), kind, text: text.trim().slice(0, 2000), ...ref }] });
  toast('Kaydedildi. Teşekkürler; "Bildirdiğin hatalar" bölümünde duruyor.');
  return true;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-report]'); if (!b) return;
  const q = b.dataset.report;
  reportError(q.startsWith('q-') ? { q, topic: ctx.qIndex[q]?.topic } : { topic: q });
});
const place = x => x.q ? `${topicTitle(x.topic)} · soru ${x.q}` : x.topic ? topicTitle(x.topic) : x.where || '';
const asText = l => l.map((x, i) => `${i + 1}. ${x.kind} (${place(x)})${x.text ? ': ' + x.text : ''}`).join('\n');

register('hatalar', async out => {
  out.title = 'Bildirdiğin hatalar';
  const { list } = await getKV('hatalar', { list: [] });
  const l = [...list].reverse();
  out.body = `<div class="read"><h1>Bildirdiğin hatalar</h1>${l.length ? `<p class="lead">${plural(l.length, 'kayıt')} var. ${cloud.phase === 'yok' ? 'Listeyi kopyalayıp Claude\'a yapıştır.' : 'Claude\'a "bildirdiğim hataları düzelt" yazman yeterli; kopyalayıp yapıştırabilirsin de.'}</p>
    <div class="row"><button class="btn primary" id="snd" hidden>Claude'a gönder</button><button class="btn" id="cp">Listeyi kopyala</button></div><p class="small muted" id="sn" role="status"></p>
    <ul class="list" style="margin-top:var(--s-4)">${l.map(x => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(x.kind)}</span><span class="s">${esc(x.topic ? topicTitle(x.topic) + (x.q ? ' (soru)' : '') : x.where || '')} · ${esc(fmtDate(x.at))}</span>${x.text ? `<span class="s">${esc(x.text)}</span>` : ''}</span><button class="btn quiet sm" data-del="${esc(x.id)}">Kaldır</button></div></li>`).join('')}</ul>`
    : '<p class="lead">Henüz bildirdiğin bir hata yok. Bir soruyu cevaplayınca altında, konu ekranında ise en sonda "hata var" bağlantısı görürsün.</p>'}
    <section class="sect"><button class="btn" id="add">Uygulama hatası bildir</button></section></div>`;
  out.after = m => {
    m.querySelector('#add').onclick = async () => { if (await reportError({ where: 'Uygulama' }, KINDS[3])) render(); };
    m.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { const r = await getKV('hatalar', { list: [] }); await putKV('hatalar', { list: r.list.filter(x => x.id !== b.dataset.del) }); render(); });
    if (!l.length) return;
    const note = m.querySelector('#sn');
    m.querySelector('#cp').onclick = async () => {
      try { await navigator.clipboard.writeText(asText(l)); note.textContent = 'Kopyalandı.'; }
      catch { sheet(`<textarea rows="8" readonly>${esc(asText(l))}</textarea>`, undefined, { title: 'Metni seçip kopyala' }); }
    };
    const b = m.querySelector('#snd');
    window.claude?.use?.('room').then(async room => {
      const can = await room?.canSendToClaudeSession?.().catch(() => 'off');
      b.hidden = can !== 'available';
      const deliver = 'userActivation' in MessageEvent.prototype ? 'send' : 'stage';
      b.onclick = () => {
        note.textContent = '';
        room.sendToClaudeSession({ bildirilenHatalar: l.map(({ id, at, ...x }) => x) }, { deliver }).then(() => { note.textContent = 'Kanala bak.'; }).catch(() => { note.textContent = 'Claude\'a ulaşmamış olabilir. Listeyi kopyalayıp yapıştırabilirsin.'; });
      };
    }).catch(() => { });
  };
});

// ---- haftalık özet (pazartesiden pazara; gün 04:00'te döner)
export const weekStart = (now = Date.now()) => { const d = new Date(startOfDay(now)); const k = (d.getDay() + 6) % 7; return new Date(d.getFullYear(), d.getMonth(), d.getDate() - k, 4).getTime(); };
const addDays = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 4).getTime(); };
export async function weekData(a, b) {
  const at = ctx.attempts.filter(x => x.at >= a && x.at < b && !x.skip), logs = (await ctx.store.all('logs')).filter(l => l.at >= a && l.at < b && l.src !== 'soru');
  const done = Object.values(ctx.topicState).filter(t => t.doneAt >= a && t.doneAt < b && ctx.topicMeta[t.id]).map(t => t.id);
  const by = {}; for (const x of at) if (ctx.topicMeta[x.topic]) { const t = by[x.topic] = by[x.topic] || { n: 0, bad: 0 }; t.n++; if (!x.correct) t.bad++; }
  return { days: new Set([...at.map(x => x.at), ...logs.map(x => x.at), ...done.map(t => ctx.topicState[t].doneAt)].map(x => startOfDay(x))).size, q: at.length, ok: at.filter(x => x.correct).length, cards: logs.length, done, hard: Object.entries(by).filter(([, x]) => x.bad).sort((x, y) => y[1].bad - x[1].bad || y[1].bad / y[1].n - x[1].bad / x[1].n).slice(0, 4) };
}
/** Sıfır olanlar yazılmaz */
function headline(w) {
  const x = [w.done.length && `${plural(w.done.length, 'konu')} bitirdin`, w.q && `${plural(w.q, 'soru')} çözdün`, !w.done.length && !w.q && `${plural(w.cards, 'kart')} tekrarladın`].filter(Boolean);
  return x.join(', ') + '.';
}
register('hafta', async (out, p) => {
  const back = p.back || 0, s = addDays(weekStart(), -7 * back), e = addDays(s, 7);
  out.title = 'Haftalık özet';
  const w = await weekData(s, e), pr = await weekData(addDays(s, -7), s), pc = x => x.q ? Math.round(x.ok / x.q * 100) : null;
  const f = t => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  const quiet = !w.days, cmp = pc(w) != null && pc(pr) != null && pr.q >= 10 && w.q >= 10 ? pc(w) - pc(pr) : null;
  const d0 = startOfDay(Date.now()), load = Array.from({ length: 7 }, (_, i) => { const a = i ? addDays(d0, i) : 0, b = addDays(d0, i + 1); const inn = x => x >= a && x < b; return { t: addDays(d0, i), n: Object.values(ctx.cards).filter(c => ctx.topicMeta[ctx.cardIndex[c.id]] && inn(c.due || 0)).length + liveQs(Object.keys(ctx.qdue)).filter(q => inn(ctx.qdue[q].due)).length }; });
  const max = Math.max(1, ...load.map(x => x.n));
  out.body = `<div class="read"><p class="eyebrow">${f(s)} – ${f(e - 3600000 * 6)}</p><h1>${quiet ? (back ? 'Bu hafta çalışma kaydın yok.' : 'Bu hafta henüz başlamadın.') : headline(w)}</h1>
    <p class="lead">${quiet ? 'Sorun değil; tekrarların takvimde seni bekliyor.' : `${plural(w.days, 'gün')} çalıştın${w.cards ? `, ${plural(w.cards, 'kart')} tekrarladın` : ''}.${pc(w) != null ? ` Soruların %${pc(w)} kadarı doğru${cmp == null ? '' : Math.abs(cmp) < 3 ? '; önceki haftayla aynı düzeyde' : cmp > 0 ? `; önceki haftadan ${cmp} puan yukarıda` : `; önceki haftadan ${-cmp} puan aşağıda`}.` : ''}`}</p>
    ${w.done.length ? `<section class="sect"><h2>Öğrendiklerin</h2><ul class="list">${w.done.slice(0, 12).map(t => `<li>${link('konu', { id: t }, `<span class="grow"><span class="t">${esc(topicTitle(t))}</span></span>${icon('chev')}`)}</li>`).join('')}</ul>${w.done.length > 12 ? `<p class="small muted">ve ${w.done.length - 12} konu daha</p>` : ''}</section>` : ''}
    ${w.hard.length ? `<section class="sect"><h2>En çok zorlandıkların</h2><ul class="list">${w.hard.map(([t, x]) => `<li>${link('konu', { id: t }, `<span class="grow"><span class="t">${esc(topicTitle(t))}</span><span class="s">${x.n} sorudan ${x.bad} yanlış</span></span>${icon('chev')}`)}</li>`).join('')}</ul></section>` : ''}
    ${back ? '' : `<section class="sect"><h2>Önündeki yedi gün</h2><p class="small muted">Şimdiden takvimde olan tekrarlar; yeni konular eklendikçe artar.</p><ul class="list">${load.map((x, i) => `<li><div class="item" style="cursor:default;min-height:44px"><span style="width:6.5em">${i ? new Date(x.t).toLocaleDateString('tr-TR', { weekday: 'long' }) : 'Bugün'}</span><span class="grow"><span class="mbar" aria-hidden="true"><i style="width:${x.n / max * 100}%"></i></span></span><span class="small" style="width:3em;text-align:right">${x.n}</span></div></li>`).join('')}</ul></section>`}
    <section class="sect"><div class="row">${back < 12 ? link('hafta', { back: back + 1 }, 'Önceki hafta', 'btn') : ''}${back ? '' : '<button class="btn primary" data-tab="bugun">Bugünün planına geç</button>'}</div></section></div>`;
  if (back <= 1) putKV('hafta', { seen: weekStart() });
});
/** Yeni haftanın ilk açılışında Bugün ekranında tek satırlık davet */
export async function weekInvite() {
  const s = weekStart(), h = await getKV('hafta', {});
  if (h.seen === s) return '';
  const w = await weekData(addDays(s, -7), s); if (!w.days) return '';
  return `<section class="sect"><div class="panel soft"><h2 class="sub">Geçen haftanın özeti hazır</h2><p>${headline(w)}</p>${link('hafta', { back: 1 }, 'Özeti aç', 'btn')}</div></section>`;
}

// ---- telefon deneme listesi
const TESTS = [
  ['ac', 'Uygulamayı kapatıp yeniden aç.', 'Kaldığın yer, kart sayıların ve notların aynı olmalı.'],
  ['geri', 'Müfredat\'tan bir ders, sonra bir konu aç. Ekranın sol kenarından sağa kaydır.', 'Uygulamadan çıkmadan bir önceki ekrana dönmeli.'],
  ['kaydir', 'Müfredat listesini aşağı kaydır, bir ders aç, geri dön.', 'Liste kaldığın yerde durmalı.'],
  ['klavye', 'Bir konunun en altındaki "Notun" alanına Türkçe karakterli bir cümle yaz.', 'Klavye yazdığın yeri kapatmamalı.'],
  ['not', 'Nota bir kelime daha ekle, beklemeden geri dön, konuyu yeniden aç.', 'Son yazdığın kelime yerinde olmalı.'],
  ['soru', 'Mini sınavda üç soru çöz; birini bilerek yanlış yap.', 'Yalnız doğru şık ve senin yanlışın renklenmeli, altta tek şerit çıkmalı.'],
  ['kart', 'Tekrar ekranında beş kart notla. Bir düğmeye hızlıca iki kez dokun.', 'Kart atlanmamalı.'],
  ['sinav', 'Karışık sınav başlat, iki soru çöz, sayfayı yenile.', 'Bugün ekranında "Sınava devam et" çıkmalı.'],
  ['yan', 'Telefonu yan çevir, sonra düzelt.', 'Yazılar taşmamalı, alt menü görünmeli.'],
  ['ses', 'Bir konuda "Dinle" düğmesine dokun. Duraklat, sürdür.', 'Türkçe okumalı ve okunan paragraf işaretlenmeli.'],
  ['pdf', 'Aynı konuda "PDF" düğmesine dokun.', 'Dosya açılmalı ya da kaydedilmeli; Türkçe harfler düzgün olmalı.'],
  ['kopya', 'Ayarlar > Yedekleme bölümünden yedeği kopyala, Notlar uygulamasına yapıştır.', 'Uzun bir metin yapışmalı.'],
  ['esit', 'Varsa bilgisayarda ya da başka bir telefonda aynı bağlantıyı aç.', 'Az önce yazdığın not birkaç saniye içinde orada da görünmeli.'],
];
register('telefon', async out => {
  out.title = 'Telefon denemesi';
  const { v } = await getKV('telefon', { v: {} });
  const n = TESTS.filter(t => v[t[0]]).length;
  out.body = `<div class="read"><h1>15 dakikada telefonunda dene</h1><p class="lead">Sırayla yap, olanı işaretle. Beklediğin olmazsa "Olmadı"ya dokun ve ne gördüğünü yaz.</p><p class="small muted" id="tn" role="status">${n} / ${TESTS.length} tamam</p>
    <ol class="tests">${TESTS.map(([k, a, b], i) => `<li><label class="check"><input type="checkbox" data-t="${k}" ${v[k] ? 'checked' : ''}><span><b>${i + 1}. ${esc(a)}</b><br><span class="small muted">${esc(b)}</span></span></label><button class="btn quiet sm" data-bad="${k}">Olmadı</button></li>`).join('')}</ol>
    <section class="sect">${link('hatalar', {}, 'Bildirdiğin hataları gör', 'btn')}</section></div>`;
  out.after = m => {
    m.querySelectorAll('[data-t]').forEach(c => c.onchange = async () => { const r = await getKV('telefon', { v: {} }); const nv = { ...r.v }; if (c.checked) nv[c.dataset.t] = true; else delete nv[c.dataset.t]; await putKV('telefon', { v: nv }); m.querySelector('#tn').textContent = `${TESTS.filter(t => nv[t[0]]).length} / ${TESTS.length} tamam`; });
    m.querySelectorAll('[data-bad]').forEach(b => b.onclick = () => { const i = TESTS.findIndex(t => t[0] === b.dataset.bad); reportError({ where: `Telefon denemesi, ${i + 1}. adım: ${TESTS[i][1]}` }, KINDS[3]); });
  };
});
