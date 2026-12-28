// Ek ekranlar: hata bildirme, ÖSYM soruları, prova sonuçları, haftalık özet, telefon deneme listesi.
import { register, esc, icon, link, render, toast, sheet } from './core.js';
import { ctx, getKV, putKV, delKV, topicTitle, topicMastery, prioritize, tstate, liveQs, isHidden } from '../ctx.js';
import { startOfDay } from '../engine/fsrs.js';
import { plural, fmtDate } from '../lib/tr.js';
import { recentRuns } from './exam.js';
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

// ---- ÖSYM soruları: sorular uygulamaya alınmaz; ÖSYM'nin kendi belgesi açılır, cevaplar buraya girilir
const SETS = {
  ornek: { title: '2026 özel eğitim örnek soruları', sub: 'ÖSYM, Mart 2026 · 8 soru · anahtarı hazır', n: 8, key: 'BBEACDAC', url: 'https://dokuman.osym.gov.tr/pdfdokuman/2026/GENEL/oeo-sk_agsd04032026.pdf', topics: ['t6-3', 't3-7', 't10-7', 't6-7', 't3-7', 't9-3', 't44-1', 't11-1'] },
  yayin: { title: '2026 özel eğitim testinden yayımlananlar', sub: 'ÖSYM, Temmuz 2026 · 5 soru · anahtar sorunun yanında', n: 5, url: 'https://dokuman.osym.gov.tr/web/2026/7/2026-meb-ags-ogretmenlik-alan-bilgisi-ozel-egitim-testi-ve-cevap-anahtari-10-26x8enb2.pdf', topics: ['t10-1', 't10-7', 't15-1', 't2-4', 't8-4'] },
  kendi: { title: 'Elindeki başka bir deneme', sub: 'Kitap, kurs ya da ÖSYM kitapçığın · istediğin sayıda soru', n: 50 },
};
const setOK = s => ({ ...s, topics: s.topics?.map(t => ctx.topicMeta[t] ? t : null) });

register('osym', async out => {
  out.title = 'ÖSYM soruları';
  const { list } = await getKV('osym', { list: [] });
  const dr = await getKV('osymTaslak', { v: {} });
  out.body = `<div class="read"><h1>Gerçek sorularla kendini dene</h1><p class="lead">Soruları ÖSYM'nin kendi belgesinden çöz, cevaplarını buraya gir. Yanlış çıkan konular tekrar planına girer.</p>
    <p class="small muted">ÖSYM, 2026 testinin yalnızca onda birini herkese açtı. Sınava girdiysen kendi kitapçığının tamamını ÖSYM'nin Aday İşlemleri Sistemi'nden görebilirsin; onu da "Elindeki başka bir deneme" ile girebilirsin.</p>
    <ul class="list">${Object.entries(SETS).map(([k, s]) => `<li>${link('osym-cevap', { set: k }, `<span class="grow"><span class="t">${esc(s.title)}</span><span class="s">${esc(s.sub)}${dr.v[k] ? ' · yarım kaldı' : ''}</span></span>${icon('chev')}`)}</li>`).join('')}</ul>
    ${list.length ? `<section class="sect"><h2 class="sub">Önceki sonuçların</h2><ul class="list">${[...list].reverse().slice(0, 20).map(x => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(SETS[x.set]?.title || 'Deneme')}</span><span class="s">${esc(fmtDate(x.at))} · ${x.right} doğru, ${x.wrong} yanlış, ${x.blank} boş</span></span><span class="small">Net ${num(x.net)}</span></div></li>`).join('')}</ul></section>` : ''}</div>`;
});

register('osym-cevap', async (out, p) => {
  const S = setOK(SETS[p.set] || SETS.ornek), own = p.set === 'kendi';
  out.title = 'Cevaplarını gir';
  const dr = await getKV('osymTaslak', { v: {} });
  const d = dr.v[p.set] || { n: own ? 0 : S.n, a: [], k: [], c: [], step: 1 };
  const LET = ['A', 'B', 'C', 'D', 'E'];
  const keep = async () => { const r = await getKV('osymTaslak', { v: {} }); await putKV('osymTaslak', { v: { ...r.v, [p.set]: d } }); };
  const drop = async () => { const r = await getKV('osymTaslak', { v: {} }); delete r.v[p.set]; if (Object.keys(r.v).length) await putKV('osymTaslak', { v: r.v }); else await delKV('osymTaslak'); };
  const courses = Object.values(ctx.courses).filter(c => c.nt && !isHidden(c.id)).sort((a, b) => (b.w || 0) - (a.w || 0) || a.title.localeCompare(b.title, 'tr'));
  const rowHTML = (i, bag, blank) => `<div class="arow" role="group" aria-label="${i + 1}. soru"><b>${i + 1}</b>${LET.map(l => `<button type="button" class="abtn" data-r="${i}" data-l="${l}" aria-pressed="${bag[i] === l}">${l}</button>`).join('')}${blank ? `<button type="button" class="abtn wide" data-r="${i}" data-l="" aria-pressed="${!bag[i]}">Boş</button>` : ''}</div>`;
  out.body = '<div class="read" id="os"></div>';
  out.after = m => {
    const box = m.querySelector('#os');
    const head = `<h1>${esc(S.title)}</h1>${S.url ? `<p><a class="btn" href="${esc(S.url)}" target="_blank" rel="noopener noreferrer">${icon('doc')} Soruları ÖSYM belgesinde aç</a></p>` : ''}`;
    const wireRows = bag => box.querySelectorAll('.abtn').forEach(b => b.onclick = () => { const i = +b.dataset.r; bag[i] = b.dataset.l || null; box.querySelectorAll(`[data-r="${i}"]`).forEach(x => x.setAttribute('aria-pressed', String(x === b))); keep(); prog(); });
    let prog = () => { };
    const draw = () => {
      window.scrollTo(0, 0);
      if (!d.n) {
        box.innerHTML = head + `<label class="f" for="cnt">Kaç soru var?</label><input type="number" id="cnt" min="1" max="120" value="50" inputmode="numeric" style="max-width:140px"><div class="row" style="margin-top:var(--s-4)"><button class="btn primary" id="ok">Cevapları girmeye başla</button></div>`;
        box.querySelector('#ok').onclick = () => { const n = Math.round(+box.querySelector('#cnt').value); if (!(n >= 1 && n <= 120)) { toast('1 ile 120 arasında bir sayı yaz.'); return; } d.n = n; keep(); draw(); };
        return;
      }
      const ix = Array.from({ length: d.n }, (_, i) => i);
      if (d.step === 1) {
        box.innerHTML = head + `<p class="small muted">Belgede anahtar da var; önce kendi cevaplarını işaretle. Emin olmadığını boş bırak: 4 yanlış 1 doğruyu götürür.</p><h2 class="sub">Senin cevapların</h2>${ix.map(i => rowHTML(i, d.a, true)).join('')}<p class="small muted" id="pg"></p><button class="btn primary big" id="nx">${S.key ? 'Sonucu gör' : 'Cevap anahtarına geç'}</button>`;
        prog = () => { box.querySelector('#pg').textContent = `${ix.filter(i => d.a[i]).length} / ${d.n} soru işaretli.`; }; prog(); wireRows(d.a);
        box.querySelector('#nx').onclick = () => { if (!ix.some(i => d.a[i])) { toast('Önce en az bir soruyu işaretle.'); return; } if (S.key) { d.k = [...S.key]; finish(); } else { d.step = 2; keep(); draw(); } };
        return;
      }
      box.innerHTML = head + `<h2 class="sub">Doğru cevaplar</h2><p class="small muted">Belgedeki cevap anahtarından gir.</p>${ix.map(i => `${rowHTML(i, d.k, false)}<p class="small muted mine">Senin cevabın: ${d.a[i] || 'boş'}</p>`).join('')}<p class="small muted" id="pg"></p><div class="row"><button class="btn" id="bk">Cevaplarıma dön</button><button class="btn primary" id="nx">Sonucu gör</button></div>`;
      prog = () => { box.querySelector('#pg').textContent = `${ix.filter(i => d.k[i]).length} / ${d.n} anahtar girildi.`; }; prog(); wireRows(d.k);
      box.querySelector('#bk').onclick = () => { d.step = 1; keep(); draw(); };
      box.querySelector('#nx').onclick = () => { const miss = ix.filter(i => !d.k[i]); if (miss.length) { toast(`${miss.length} sorunun anahtarı eksik: ${miss.slice(0, 5).map(i => i + 1).join(', ')}${miss.length > 5 ? '…' : ''}`); return; } finish(); };
    };
    const finish = async () => {
      const ix = Array.from({ length: d.n }, (_, i) => i);
      const bad = ix.filter(i => d.a[i] !== d.k[i]), wrong = bad.filter(i => d.a[i]).length, right = d.n - bad.length, blank = bad.length - wrong;
      const net = right - wrong / 4, rec = { id: newId(), at: Date.now(), set: p.set, n: d.n, right, wrong, blank, net };
      const planned = S.topics ? [...new Set(bad.map(i => S.topics[i]).filter(Boolean))] : [];
      const r = await getKV('osym', { list: [] });
      await putKV('osym', { list: [...r.list, { ...rec, miss: planned }] });
      await drop(); if (planned.length) await prioritize(planned);
      window.scrollTo(0, 0);
      box.innerHTML = `<p class="eyebrow">${esc(S.title)}</p><h1>${right} / ${d.n} doğru</h1><p class="lead">Net: ${num(net)}. ${wrong} yanlış, ${blank} boş.</p>
        <ul class="list">${bad.map(i => `<li><div class="item osr" style="cursor:default"><span class="grow"><span class="t">${i + 1}. soru: doğru cevap ${d.k[i]}</span><span class="s">Senin cevabın: ${d.a[i] || 'boş'}${S.topics?.[i] ? ' · ' + esc(topicTitle(S.topics[i])) : ''}</span>${own ? `<label class="sr" for="cs${i}">${i + 1}. sorunun dersi</label><select id="cs${i}" data-cs="${i}"><option value="">Hangi derstendi?</option>${courses.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('')}</select>` : ''}</span></div></li>`).join('')}</ul>
        ${planned.length ? `<section class="sect"><h2>Planına girenler</h2><ul class="list">${planned.map(t => `<li>${link('konu', { id: t }, `<span class="grow"><span class="t">${esc(topicTitle(t))}</span></span>${icon('chev')}`)}</li>`).join('')}</ul><p class="small muted">Açmadığın konular yeni konu sırasında öne geçti; açtıklarından yarından başlayarak birer soru gelecek.</p></section>` : ''}
        ${own && bad.length ? '<section class="sect"><p class="small muted">Yanlış ve boş sorularının dersini seçersen o derslerdeki en zayıf konuların plana girer.</p><button class="btn primary" id="pl">Seçtiklerimi plana al</button></section>' : ''}
        <section class="sect"><div class="row"><button class="btn" data-tab="bugun">Bugün ekranına dön</button>${link('provalar', {}, 'Bütün prova sonuçların', 'btn')}</div></section>`;
      const pl = box.querySelector('#pl');
      if (pl) pl.onclick = async () => {
        const used = new Set();
        for (const s of box.querySelectorAll('[data-cs]')) {
          const c = ctx.courses[s.value]; if (!c) continue;
          const ts = c.units.flatMap(u => u.topics).filter(t => !used.has(t));
          const t = ts.filter(x => tstate(x).status !== 'new').map(x => [x, topicMastery(x).score]).filter(x => x[1] < 70).sort((a, b) => a[1] - b[1])[0]?.[0] || ts.find(x => tstate(x).status === 'new') || ts[0];
          if (t) used.add(t);
        }
        if (!used.size) { toast('Önce en az bir sorunun dersini seç.'); return; }
        pl.disabled = true; await prioritize([...used]);
        const q = await getKV('osym', { list: [] }); await putKV('osym', { list: q.list.map(x => x.id === rec.id ? { ...x, miss: [...used] } : x) });
        pl.textContent = `${used.size} konu plana alındı`;
      };
    };
    draw();
  };
});

// ---- prova sonuçları
async function provaData() {
  const h = (await getKV('examHistory', { list: [] })).list.filter(x => x.mode === 'oabt');
  const runs = recentRuns(ctx.attempts);
  const net = x => {
    if (typeof x.net === 'number') return x.net;
    const r = runs.find(l => l.length && x.at >= l[l.length - 1].at - 5000 && x.at - l[l.length - 1].at < 2 * 3600000);
    const w = r ? r.filter(a => !a.correct).length : Math.max(0, x.n - x.right);
    return x.right - w / 4;
  };
  const o = (await getKV('osym', { list: [] })).list.filter(x => x.n >= 40);
  const all = [...h.map(x => ({ at: x.at, net: net(x), n: x.total || 50, right: x.right, src: 'Uygulama provası' })), ...o.map(x => ({ at: x.at, net: x.net, n: x.n, right: x.right, src: 'Girdiğin deneme' }))].sort((a, b) => a.at - b.at);
  return { all, runs };
}
/** Tek çizgi: her provanın neti 50 soruya oranlanır */
export function netChart(xs) {
  const W = Math.min(640, Math.max(320, innerWidth - 32)), H = 220, L = 40, R = 16, T = 24, B = 34, pt = xs.slice(-12), v = pt.map(x => x.net / x.n * 50);
  const X = i => pt.length < 2 ? (L + W - R) / 2 : L + 10 + i * (W - L - R - 20) / (pt.length - 1), lo = Math.min(0, Math.floor(Math.min(...v) / 10) * 10), Y = n => T + (50 - n) / (50 - lo) * (H - T - B);
  const ticks = []; for (let t = lo; t <= 50; t += lo < 0 ? 20 : 10) ticks.push(t);
  const d = at => new Date(at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  const every = Math.ceil(pt.length / (W < 480 ? 4 : 6));
  return `<svg class="chart net" viewBox="0 0 ${W} ${H}" role="img" aria-label="Netlerin: ${pt.map((x, i) => `${d(x.at)} ${num(v[i], 1)}`).join(', ')}">
    ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${t}</text>`).join('')}
    ${pt.length > 1 ? `<polyline points="${pt.map((_, i) => `${X(i)},${Y(v[i])}`).join(' ')}" class="line"/>` : ''}
    ${pt.map((x, i) => `<circle cx="${X(i)}" cy="${Y(v[i])}" r="5" class="dot"><title>${d(x.at)}: ${num(v[i], 1)}</title></circle>${i === pt.length - 1 || i === 0 ? `<text x="${X(i)}" y="${Y(v[i]) - 11}" text-anchor="${i && pt.length > 1 ? 'end' : pt.length > 1 ? 'start' : 'middle'}" class="val">${num(v[i], 1)}</text>` : ''}${(pt.length - 1 - i) % every === 0 ? `<text x="${X(i)}" y="${H - 10}" text-anchor="${i === pt.length - 1 && i ? 'end' : i ? 'middle' : pt.length > 1 ? 'start' : 'middle'}">${d(x.at)}</text>` : ''}`).join('')}</svg>`;
}
register('provalar', async out => {
  out.title = 'Prova sonuçların';
  const { all, runs } = await provaData();
  if (!all.length) { out.body = `<div class="state">${icon('chart')}<h3>Henüz prova sonucun yok</h3><p>ÖABT provasını bitirdikçe ya da en az 40 soruluk bir denemenin cevaplarını girdikçe netlerin burada çizilir.</p><div class="row" style="justify-content:center">${link('sinav-sec', {}, 'Sınavlara git', 'btn primary')}${link('osym', {}, 'Deneme gir', 'btn')}</div></div>`; return; }
  const r = await fetch('content/exams.json'); if (!r.ok) throw new Error('exams.json yüklenemedi');
  const ex = await r.json(), partOf = {}; for (const pt of ex.oabt.parts) for (const c of pt.courses) partOf[c] = partOf[c] || pt.name;
  const by = {}; for (const a of runs.slice(-3).flat()) { const n = partOf[a.course || ctx.topicMeta[a.topic]?.c]; if (!n) continue; by[n] = by[n] || { n: 0, ok: 0 }; by[n].n++; if (a.correct) by[n].ok++; }
  const parts = Object.entries(by).filter(([, x]) => x.n >= 2).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n);
  const last = all[all.length - 1], first = all[0], diff = last.net / last.n * 50 - first.net / first.n * 50;
  out.body = `<div class="read"><h1>Son netin ${num(last.net / last.n * 50, 1)}</h1><p class="lead">${all.length > 1 ? `${plural(all.length, 'prova')} çözdün. İlk provadan bu yana ${Math.abs(diff) < 0.5 ? 'netin aynı düzeyde' : `${num(Math.abs(diff), 1)} net ${diff > 0 ? 'arttı' : 'azaldı'}`}.` : 'Değişimi görmek için birkaç hafta sonra bir prova daha çöz.'}</p></div>
    <figure style="margin:var(--s-4) 0"><figcaption class="small muted">50 soruya göre net${all.length > 12 ? ', son 12 prova' : ''}</figcaption><div class="scroll" tabindex="0" role="group" aria-label="Net grafiği">${netChart(all)}</div></figure>
    ${parts.length ? `<section class="sect read"><h2>Bölümler, en zayıftan başlayarak</h2><p class="small muted">Uygulamadaki son ${Math.min(3, runs.length)} provana göre; boş bıraktıkların sayılmaz.</p><ul class="list">${parts.map(([n, x]) => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(n)}</span><span class="mbar" aria-hidden="true"><i style="width:${x.ok / x.n * 100}%"></i></span></span><span class="small">${x.ok} / ${x.n}</span></div></li>`).join('')}</ul></section>` : ''}
    <section class="sect read"><h2>Bütün provalar</h2><ul class="list">${[...all].reverse().map(x => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(fmtDate(x.at))}</span><span class="s">${x.src} · ${x.right} / ${x.n} doğru</span></span><span class="small">Net ${num(x.net)}</span></div></li>`).join('')}</ul></section>`;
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
