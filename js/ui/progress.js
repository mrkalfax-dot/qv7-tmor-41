// Gelişimim: ustalık haritası, zayıf kavramlar, unutulmak üzere olanlar, emin olup yanıldıkların, haftalık özet. Doğrulanacaklar listesi.
import { register, esc, icon, link, ring, autosave } from './core.js';
import { ctx, topicMastery, courseMastery, forgettingSoon, topicTitle, getQuestion, courseSem, liveQs, saveNote, getKV } from '../ctx.js';
import { startOfDay } from '../engine/fsrs.js';
import { band } from '../engine/mastery.js';
import { plural, compareTr } from '../lib/tr.js';

register('gelisim', async (out) => {
  out.title = 'Gelişimim';
  const now = Date.now(), week = now - 7 * 86400000;
  const opened = Object.values(ctx.topicState).filter(t => t.status !== 'new' && ctx.topicMeta[t.id]).map(t => t.id);
  const ms = opened.map(t => ({ t, m: topicMastery(t, now) }));
  const weak = ms.filter(x => x.m.n && x.m.score < 55).sort((a, b) => a.m.score - b.m.score).slice(0, 8);
  const soon = forgettingSoon(now, 6);
  const wAtt = ctx.attempts.filter(a => a.at >= week);
  const logs = await ctx.store.all('logs'), errs = (await getKV('hatalar', { list: [] })).list;
  const wLogs = logs.filter(l => l.at >= week && l.src !== 'soru'); // yanlış sorunun karta işlediği kayıt, kart tekrarı değildir
  const wDone = Object.values(ctx.topicState).filter(t => t.doneAt && t.doneAt >= week && ctx.topicMeta[t.id]).length;
  const days = new Set([...wAtt, ...wLogs].map(x => startOfDay(x.at))).size;
  const misQ = (await Promise.all(liveQs(ctx.misList).slice(-12).reverse().map(getQuestion))).filter(Boolean);
  // eminlik ayarı: son 100 deneme (boş bırakılanlar ve seviye belirleme hariç)
  const cal = ctx.attempts.filter(a => !a.skip && a.mode !== 'seviye' && a.conf).slice(-100);
  const sure = cal.filter(a => a.conf === 'sure'), unsure = cal.filter(a => a.conf !== 'sure');
  const pct = xs => xs.length ? Math.round(xs.filter(a => a.correct).length / xs.length * 100) : null;
  const pS = pct(sure), pU = pct(unsure);
  const calHTML = sure.length >= 10 ? `<section class="sect"><h2>Eminlik ayarın</h2><p>Son ${plural(cal.length, 'soru')}: "Eminim" dediğinde %${pS} doğru${pU != null ? `, "Emin değilim" dediğinde %${pU} doğru` : ''}.</p>
    <p class="small muted">${pS < 85 ? 'Eminim dediğinde yanılma payın yüksek; emin olmadan önce şıkların gerekçesini kafanda söyle.' : pU != null && pU >= 85 ? 'Emin olmadığın sorularda da çoğunlukla doğru yapıyorsun; kendine biraz daha güvenebilirsin.' : 'Eminliğin doğruluğunla uyumlu. Böyle devam et.'}</p></section>` : '';
  const courses = Object.values(ctx.courses).filter(c => c.nt).sort((a, b) => (courseSem(a) || 9) - (courseSem(b) || 9) || compareTr(a.title, b.title));
  out.body = `<section class="hero"><h1>Neyi gerçekten biliyorsun?</h1><p class="lead">Ustalık puanı doğruluk, eminlik, uygulama sorusu başarısı ve kartları hatırlama olasılığından hesaplanır; çalışmadığın konularda zamanla azalır. Bir konuya dokunup nedenini görebilirsin.</p></section>
  <section class="sect"><h2>Bu hafta</h2><div class="stats four">
    <div class="stat"><b>${days}</b><span>çalıştığın gün</span></div><div class="stat"><b>${wLogs.length}</b><span>kart tekrarı</span></div>
    <div class="stat"><b>${wAtt.length}</b><span>soru${wAtt.length ? ` · %${Math.round(wAtt.filter(a => a.correct).length / wAtt.length * 100)} doğru` : ''}</span></div><div class="stat"><b>${wDone}</b><span>bitirilen konu</span></div></div><ul class="list" style="margin-top:var(--s-4)"><li>${link('hafta', {}, `<span class="grow"><span class="t">Haftalık özet</span><span class="s">Öğrendiklerin, zorlandıkların ve önündeki yedi gün</span></span>${icon('chev')}`)}</li><li>${link('provalar', {}, `<span class="grow"><span class="t">Prova sonuçların</span><span class="s">Netlerin ve zayıf bölümlerin</span></span>${icon('chev')}`)}</li></ul></section>
  <section class="sect"><h2>Ustalık haritası</h2><ul class="list">${courses.map(c => { const m = courseMastery(c.id) || 0; return `<li>${link('ustalik', { course: c.id }, `${ring(m)}<span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${band(m).label} · ${c.nt} konu</span></span>${icon('chev')}`)}</li>`; }).join('')}</ul></section>
  ${calHTML}
  <section class="sect"><h2>Emin olup yanıldıkların</h2>${misQ.length ? `<p class="small muted">En değerli veri bu: yanlış bildiğin şeyler. Günlük plan bu soruları önce yeniden sorar.</p><ul class="list">${misQ.map(q => `<li>${link('konu', { id: q.topic, reteach: true, depth: 'ogret' }, `<span class="grow"><span class="t">${esc(q.stem.slice(0, 110))}${q.stem.length > 110 ? '…' : ''}</span><span class="s">${esc(topicTitle(q.topic))}</span></span>${icon('chev')}`)}</li>`).join('')}</ul>${link('sinav', { mode: 'yanilgi' }, 'Bu soruları yeniden çöz', 'btn')}` : '<p class="muted">Henüz yok. Sorularda eminliğini işaretledikçe burası dolar.</p>'}</section>
  <section class="sect"><h2>Zayıf konular</h2>${weak.length ? `<ul class="list">${weak.map(x => `<li>${link('konu', { id: x.t }, `<span class="grow"><span class="t">${esc(topicTitle(x.t))}</span><span class="s">${esc(x.m.reasons[0])}</span></span><span class="small muted">Ustalık ${x.m.score}</span>`)}</li>`).join('')}</ul>` : '<p class="muted">Zayıf görünen bir konu yok ya da henüz yeterli veri yok.</p>'}</section>
  <section class="sect"><h2>Unutulmak üzere olanlar</h2>${soon.length ? `<ul class="list">${soon.map(({ c, r }) => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(topicTitle(ctx.cardIndex[c.id]))}</span><span class="s">Hatırlama olasılığı yaklaşık %${Math.round(r * 100)}</span></span></div></li>`).join('')}</ul>` : '<p class="muted">Takvimde kart oldukça burada görünür.</p>'}</section>
  <section class="sect"><ul class="list"><li>${link('dogrulanacak', {}, `${icon('flag')}<span class="grow"><span class="t">Doğrulanacak bilgiler</span><span class="s">${plural(ctx.index.verify.filter(x => ctx.topicMeta[x.topic]).length, 'madde')}</span></span>${icon('chev')}`)}</li><li>${link('notlar', {}, `${icon('note')}<span class="grow"><span class="t">Notlarım ve işaretlediklerim</span><span class="s">${plural(Object.keys(ctx.notes).length, 'kayıt')}</span></span>${icon('chev')}`)}</li><li>${link('hatalar', {}, `${icon('alert')}<span class="grow"><span class="t">Bildirdiğin hatalar</span><span class="s">${plural(errs.length, 'kayıt')}</span></span>${icon('chev')}`)}</li></ul></section>`;
});

register('ustalik', async (out, p) => {
  const c = ctx.courses[p.course];
  if (!c) { out.title = 'Ders'; out.body = '<p>Ders bulunamadı.</p>'; return; }
  out.title = c.title;
  out.body = `<div class="read"><h1>${esc(c.title)}</h1>${c.units.map(u => `<section class="sect"><h2 class="sub">${esc(u.title)}</h2>${u.topics.map(t => { const m = topicMastery(t); return `<details class="panel" style="margin-bottom:var(--s-2)"><summary style="cursor:pointer;display:flex;gap:12px;align-items:center">${ring(m.score)}<span><b>${esc(topicTitle(t))}</b><br><span class="small muted">${band(m.score).label}</span></span></summary><ul class="small" style="margin-top:var(--s-3)">${m.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>${link('konu', { id: t }, 'Konuyu aç', 'btn sm')}</details>`; }).join('')}</section>`).join('')}</div>`;
});

register('dogrulanacak', async (out) => {
  out.title = 'Doğrulanacak bilgiler';
  const v = ctx.index.verify.filter(x => ctx.topicMeta[x.topic]);
  const mev = v.filter(x => x.kind === 'mevzuat'), ic = v.filter(x => x.kind !== 'mevzuat');
  const by = {}; for (const x of ic) (by[x.topic] = by[x.topic] || []).push(x);
  out.body = `<div class="read"><h1>Doğrulanması gerekenler</h1><p class="lead">Bu ifadeler kaynaklarda ayrışan sayılar, tarih ve madde ayrıntıları ya da genel bilgiyle yazılmış kısımlar. Sınavda ya da resmî bir işte kullanmadan önce birincil kaynaktan kontrol et.</p>
  <section class="sect"><h2>Mevzuat (${mev.length})</h2><p class="small muted">İçerik 21 Aralık 2026'da yazıldı. Güncel metin için mevzuat.gov.tr ve MEB Özel Eğitim ve Rehberlik Hizmetleri Genel Müdürlüğü.</p><ul class="list">${mev.map(x => `<li>${link('konu', { id: x.topic }, `<span class="grow"><span class="t">${esc(x.title)}</span><span class="s">${esc(x.text)}</span></span>`)}</li>`).join('')}</ul></section>
  <section class="sect"><h2>İçerik (${ic.length})</h2>${Object.entries(by).map(([t, xs]) => `<h3 style="margin-top:var(--s-5)">${link('konu', { id: t }, esc(topicTitle(t)), 'lnk')}</h3><ul>${xs.map(x => `<li>${esc(x.text)}</li>`).join('')}</ul>`).join('')}</section></div>`;
});

register('notlar', async (out) => {
  out.title = 'Notlarım';
  const ns = Object.values(ctx.notes).sort((a, b) => b.at - a.at);
  const label = { konu: 'Konu notu', aciklama: 'Kendi cümlenle', isaret: 'İşaretli konu', saha: 'Saha notu', ders: 'Ders notu' };
  // Konusu ya da dersi duran not oraya açılır; dersi silinmişse notun kendisi açılır, yazdıkların kaybolmaz.
  const row = n => {
    const inner = `<span class="grow"><span class="t">${esc(n.title || label[n.kind] || 'Not')}</span><span class="s">${label[n.kind] || 'Not'}${n.kind === 'isaret' ? '' : ' · ' + esc(n.text.slice(0, 120))}</span></span>${icon('chev')}`;
    if (n.ref && ctx.topicMeta[n.ref]) return link('konu', { id: n.ref }, inner);
    if (n.kind === 'saha') return link('saha-notlari', {}, inner);
    if (n.kind === 'ders' && ctx.courses[n.ref]) return link('ders', { id: n.ref }, inner);
    return link('not', { id: n.id }, inner);
  };
  out.body = ns.length ? `<ul class="list">${ns.map(n => `<li>${row(n)}</li>`).join('')}</ul>`
    : `<div class="state">${icon('note')}<h3>Henüz notun yok</h3><p>Konu ekranının altındaki not alanına yazdıkların ve işaretlediğin konular burada toplanır.</p><button class="btn" data-tab="mufredat">Müfredata git</button></div>`;
});

register('not', async (out, p) => {
  const n = ctx.notes[p.id];
  out.title = 'Not';
  if (!n) { out.body = '<p>Not bulunamadı.</p>'; return; }
  out.body = `<div class="read"><h1>${esc(n.title || 'Not')}</h1><p class="muted">Bu notun dersi müfredatında değil. Notun burada duruyor; istersen değiştirebilirsin.</p>${n.kind === 'isaret' ? '<p>İşaretlediğin konu.</p>' : `<label class="f" for="one">Notun</label><textarea id="one" rows="12">${esc(n.text)}</textarea><p class="small muted">Yazdıkça kaydedilir.</p>`}</div>`;
  out.after = m => { const t = m.querySelector('#one'); if (t) { const { id, text, at, ...extra } = n; autosave(t, v => saveNote(id, v, extra)); } };
});
