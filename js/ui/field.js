// Saha modu: vaka simülatörü, uygulama atölyeleri, yöntem seçici, hızlı başvuru, ilk 30 gün.
import { register, esc, icon, link, render, smooth, autosave } from './core.js';
import { ctx, topicTitle, getKV, putKV, saveNote } from '../ctx.js';
import { mountQuestion } from './question.js';
import { shuffle } from '../engine/scoring.js';
import { compareTr, fold } from '../lib/tr.js';

let F = null;
async function field() {
  if (!F) { const r = await fetch('content/field.json'); if (!r.ok) throw new Error('field.json yüklenemedi'); F = await r.json(); }
  return F;
}
const topicLinks = ids => (ids || []).filter(t => ctx.topicMeta[t]).map(t => link('konu', { id: t }, esc(topicTitle(t)), 'lnk')).join('<span aria-hidden="true"> · </span>');
const Q = { iyi: ['ok', 'Güçlü karar'], kabul: ['pri', 'Kabul edilebilir'], 'zayıf': ['bad', 'Zayıf karar'] };
const qv = k => Q[k] ? `<b class="qv ${Q[k][0]}">${Q[k][1]}</b>` : '';
const PRIV = `<div class="note info small">Not alırken öğrencini takma adla yaz. Gerçek ad, T.C. kimlik numarası ya da sağlık bilgisi girme.</div>`;

register('saha', async (out) => {
  out.title = 'Saha';
  const f = await field();
  const W = f.workshops, R = f.reference;
  const done = (await getKV('caseDone', { ids: [] })).ids;
  out.body = `<section class="hero read"><p class="eyebrow">Yarın sınıftayım</p><h1>Öğrendiğini gerçek bir öğrenciyle kullanmaya hazırlan.</h1></section>
  <section class="sect"><h2>Vaka simülatörü</h2><p class="muted read">Dallanan senaryolar. Her kararın sonucunu ve gerekçesini görürsün. ${done.length} / ${f.cases.length} vaka tamamlandı.</p>
    ${(() => { const caseRow = c => `<li>${link('vaka', { id: c.id }, `<span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${esc(c.area)}${done.includes(c.id) ? ' · tamamlandı' : ''}</span></span>${icon('chev')}`)}</li>`;
      const sorted = [...f.cases.filter(c => !done.includes(c.id)), ...f.cases.filter(c => done.includes(c.id))];
      return `<ul class="list">${sorted.slice(0, 5).map(caseRow).join('')}</ul>${sorted.length > 5 ? `<details class="more"><summary>Diğer ${sorted.length - 5} vaka</summary><ul class="list">${sorted.slice(5).map(caseRow).join('')}</ul></details>` : ''}`; })()}</section>
  <section class="sect"><h2>Uygulama atölyeleri</h2><ul class="list">${Object.entries(W).map(([k, w]) => `<li>${link('atolye', { k }, `<span class="grow"><span class="t">${esc(w.title)}</span><span class="s">${w.items.length} alıştırma</span></span>${icon('chev')}`)}</li>`).join('')}</ul></section>
  <section class="sect"><h2>Yöntem seçici</h2><p class="muted read">Hedef beceriyi, öğrencinin düzeyini ve ortamı seç; uygun yöntemleri gerekçesiyle görürsün.</p>${link('yontem-sec', {}, `${icon('route')} Yöntem seç`, 'btn primary')}</section>
  <section class="sect"><h2>Hızlı başvuru</h2><ul class="list">
    <li>${link('basvuru', {}, `${icon('doc')}<span class="grow"><span class="t">Yöntem kartları</span><span class="s">${R.methodCards.length} yöntemin adımları, veri tutma ve sık hatalar</span></span>${icon('chev')}`)}</li>
    <li>${link('kontrol-listeleri', {}, `${icon('check')}<span class="grow"><span class="t">Kontrol listeleri</span><span class="s">${R.checklists.map(c => c.title).join(', ')}</span></span>${icon('chev')}`)}</li>
    <li>${link('sozluk', {}, `${icon('book')}<span class="grow"><span class="t">Terim sözlüğü</span><span class="s">Kavramlar ve karıştırılan çiftler</span></span>${icon('chev')}`)}</li>
    <li>${link('braille', {}, `${icon('doc')}<span class="grow"><span class="t">Türkçe Braille</span><span class="s">Harf hücreleri, metin çevirici ve alıştırma</span></span>${icon('chev')}`)}</li>
  </ul></section>
  <section class="sect"><h2>İlk 30 gün</h2><p class="muted read">Dosya incelemeden aile görüşmesine, göreve başladığın ilk ayın rehberi.</p>${link('ilk30', {}, 'Rehberi aç', 'btn')}</section>
  <section class="sect"><ul class="list"><li>${link('saha-notlari', {}, `${icon('note')}<span class="grow"><span class="t">Saha notlarım</span><span class="s">${ctx.notes['saha']?.text ? esc(ctx.notes['saha'].text.slice(0, 80)) : 'Sınıfta gözlediklerini takma adla not al'}</span></span>${icon('chev')}`)}</li></ul></section>`;
});

register('saha-notlari', async (out) => {
  out.title = 'Saha notlarım';
  out.body = `<div class="read"><h1>Saha notlarım</h1>${PRIV}<label class="f" for="sn" style="margin-top:var(--s-4)">Notların</label><textarea id="sn" rows="12">${esc(ctx.notes['saha']?.text || '')}</textarea><p class="small muted">Yazdıkça kaydedilir.</p></div>`;
  out.after = m => autosave(m.querySelector('#sn'), v => saveNote('saha', v, { kind: 'saha', title: 'Saha notları' }));
});

register('vaka', async (out, p) => {
  const f = await field();
  const c = f.cases.find(x => x.id === p.id);
  out.title = c ? c.title : 'Vaka';
  if (!c) { out.body = '<p>Vaka bulunamadı.</p>'; return; }
  const path = [];
  out.body = `<div class="read"><p class="eyebrow">${esc(c.area)}</p><h1>${esc(c.title)}</h1><p class="lead">${esc(c.student)}</p><div id="v"></div></div>`;
  out.after = m => {
    const box = m.querySelector('#v');
    const node = id => {
      const n = c.nodes[id];
      const hist = path.map(h => `<div class="panel soft" style="margin-bottom:var(--s-3)"><p class="small muted" style="margin:0 0 var(--s-1)">Kararın</p><p><b>${esc(h.choice.t)}</b></p><p>${qv(h.choice.q)}</p><p>${esc(h.choice.why)}</p><p class="small"><b>Sonra:</b> ${esc(h.choice.outcome)}</p></div>`).join('');
      if (n.end) {
        const good = path.filter(h => h.choice.q === 'iyi').length;
        box.innerHTML = hist + `<section class="sect"><h2>Sonuç</h2><p>${qv(n.rating)}</p><p>${esc(n.text)}</p><p class="small muted">${path.length} kararın ${good} tanesi güçlüydü.</p>
          <h3>Akılda kalsın</h3><ul>${(c.takeaways || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul>
          ${c.topics?.length ? `<h3>İlgili konular</h3><p>${topicLinks(c.topics)}</p>` : ''}
          <div class="row"><button class="btn" id="again">Baştan dene</button><button class="btn primary" data-act="back">Vakalara dön</button></div></section>`;
        getKV('caseDone', { ids: [] }).then(d => { if (!d.ids.includes(c.id)) putKV('caseDone', { ids: [...d.ids, c.id] }); });
        box.querySelector('#again').onclick = () => { path.length = 0; node(c.start); };
        return;
      }
      const choices = shuffle(n.choices);
      box.innerHTML = hist + `<section class="sect"><p class="qstem">${esc(n.text)}</p><p class="small muted">Ne yaparsın? Bir seçenek seç.</p><div class="opts">${choices.map((ch, i) => `<button class="opt" data-c="${i}"><span class="k">${'ABC'[i] || i + 1}</span><span class="grow">${esc(ch.t)}</span></button>`).join('')}</div></section>`;
      box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const ch = choices[+b.dataset.c]; path.push({ id, choice: ch }); node(ch.next); });
      box.querySelector('.sect')?.scrollIntoView({ block: 'nearest', behavior: smooth() });
    };
    node(c.start);
  };
});

// ---- Atölyeler
register('atolye', async (out, p) => {
  const f = await field();
  const w = f.workshops[p.k];
  out.title = w.title;
  let i = 0;
  out.body = `<div class="read"><h1>${esc(w.title)}</h1><p class="lead">${esc(w.intro)}</p>${w.topics?.length ? `<p class="small">İlgili konular: ${topicLinks(w.topics)}</p>` : ''}<div class="row small muted"><span id="ix"></span></div><div id="w"></div></div>`;
  out.after = m => {
    const box = m.querySelector('#w');
    const nav = () => `<div class="row end" style="margin-top:var(--s-4)">${i + 1 < w.items.length ? '<button class="btn primary" id="nx">Sonraki alıştırma</button>' : '<button class="btn primary" data-act="back">Atölyeyi bitir</button>'}</div>`;
    const wire = () => { const b = box.querySelector('#nx'); if (b) b.onclick = () => { i++; draw(); }; };
    const checklist = (items, id) => `<fieldset style="border:0;padding:0;margin:var(--s-3) 0"><legend class="small muted">Yazdığını kontrol et</legend>${items.map((c, j) => `<label class="check"><input type="checkbox" id="${id}${j}"><span>${esc(c)}</span></label>`).join('')}</fieldset>`;
    function draw() {
      m.querySelector('#ix').textContent = `Alıştırma ${i + 1} / ${w.items.length}`;
      const it = w.items[i];
      if (p.k === 'target') {
        box.innerHTML = `<p class="small muted">Belirsiz tanım</p><p class="qstem">"${esc(it.vague)}"</p><p>${esc(it.context)}</p>
          <label class="f" for="ta">Ölçülebilir tanımını yaz</label><textarea id="ta" rows="4"></textarea>${checklist(w.checklist, 'c')}
          <button class="btn" id="show">Model tanımı göster</button><div id="res"></div>`;
        box.querySelector('#show').onclick = () => { box.querySelector('#res').innerHTML = `<div class="feedback ok"><p><b>Model tanım:</b> ${esc(it.model)}</p><p class="small">${esc(it.why)}</p></div>${nav()}`; wire(); };
      } else if (p.k === 'goals') {
        box.innerHTML = `<p class="small muted">Eğitsel performans düzeyi</p><p>${esc(it.level)}</p>
          <label class="f" for="u">Uzun dönemli amaç</label><textarea id="u" rows="3"></textarea>
          <label class="f" for="k" style="margin-top:var(--s-3)">Kısa dönemli amaçlar</label><textarea id="k" rows="5"></textarea>${checklist(w.checklist, 'g')}
          <button class="btn" id="show">Model amaçları göster</button><div id="res"></div>`;
        box.querySelector('#show').onclick = () => { box.querySelector('#res').innerHTML = `<div class="feedback ok"><p><b>UDA:</b> ${esc(it.model_uda)}</p><p><b>KDA'lar:</b></p><ol>${it.model_kda.map(k => `<li>${esc(k)}</li>`).join('')}</ol>${it.note ? `<p class="small">${esc(it.note)}</p>` : ''}</div>${nav()}`; wire(); };
      } else if (p.k === 'abc') {
        box.innerHTML = `<p>${esc(it.student)}</p><table class="vtable stackable"><caption class="sr">ABC kaydı</caption><thead><tr><th scope="col">Öncül</th><th scope="col">Davranış</th><th scope="col">Sonuç</th></tr></thead><tbody>${it.rows.map(r => `<tr><td data-th="Öncül">${esc(r.a)}</td><td data-th="Davranış">${esc(r.b)}</td><td data-th="Sonuç">${esc(r.c)}</td></tr>`).join('')}</tbody></table><div id="q" style="margin-top:var(--s-4)"></div>`;
        mountQuestion(box.querySelector('#q'), { id: 'abc' + i, t: 'mc', stem: 'Bu kayda göre davranışın olası işlevi nedir?', o: it.options, a: it.a, e: it.why + (it.next ? ' İlk adım: ' + it.next : ''), bloom: 4 }, { conf: false, topicLink: false, onDone: () => { box.insertAdjacentHTML('beforeend', nav()); wire(); } });
      } else if (p.k === 'recordType') {
        const types = Object.keys(w.types);
        box.innerHTML = `<div id="q"></div><details style="margin-top:var(--s-3)"><summary class="small" style="cursor:pointer">Kayıt türlerinin tanımları</summary><dl>${types.map(t => `<dt><b>${esc(t)}</b></dt><dd style="margin:0 0 var(--s-2)">${esc(w.types[t])}</dd>`).join('')}</dl></details>`;
        mountQuestion(box.querySelector('#q'), { id: 'rt' + i, t: 'mc', fixed: 1, stem: it.scenario, o: types.map(t => t[0].toLocaleUpperCase('tr') + t.slice(1)), a: types.indexOf(it.a), e: it.why, bloom: 3 }, { conf: false, topicLink: false, onDone: () => { box.insertAdjacentHTML('beforeend', nav()); wire(); } });
      } else if (p.k === 'taskAnalysis') {
        box.innerHTML = `<div id="q"></div>`;
        mountQuestion(box.querySelector('#q'), { id: 'ta' + i, t: 'order', stem: `"${it.skill}" becerisinin adımlarını doğru sıraya koy.`, order: it.steps, e: it.note, bloom: 3 }, { conf: false, topicLink: false, onDone: () => { box.insertAdjacentHTML('beforeend', nav()); wire(); } });
      } else if (p.k === 'graphs') {
        box.innerHTML = `<p class="small muted">${esc(it.design)} deseni</p><h2 class="sub">${esc(it.title)}</h2>${graphSVG(it)}<div id="q" style="margin-top:var(--s-4)"></div>`;
        mountQuestion(box.querySelector('#q'), { id: 'gr' + i, t: 'graph', stem: it.question, o: it.options, a: it.a, e: it.why, bloom: 4 }, { conf: false, topicLink: false, onDone: () => { box.insertAdjacentHTML('beforeend', nav()); wire(); } });
      }
    }
    draw();
  };
});

/** Tek denekli grafik: her seri ayrı panel, evre çizgileri kesikli, veri metin olarak da erişilebilir */
export function graphSVG(it) {
  const W = 640, PH = 150, L = 44, Rr = 12, T = 22;
  const maxN = Math.max(...it.series.map(s => s.phases.reduce((a, p) => a + p.data.length, 0)));
  const all = it.series.flatMap(s => s.phases.flatMap(p => p.data));
  const ymax = Math.max(100, ...all) <= 100 ? 100 : Math.ceil(Math.max(...all) / 10) * 10;
  const H = it.series.length * (PH + T) + 24;
  const x = k => L + (k + 0.5) * (W - L - Rr) / maxN;
  let svg = '';
  it.series.forEach((s, si) => {
    const top = si * (PH + T) + T, y = v => top + PH - v / ymax * PH;
    svg += `<text x="${L}" y="${top - 6}" style="font-weight:700">${esc(s.name)}</text>`;
    svg += `<line x1="${L}" y1="${top}" x2="${L}" y2="${top + PH}" stroke="var(--c-line)"/><line x1="${L}" y1="${top + PH}" x2="${W - Rr}" y2="${top + PH}" stroke="var(--c-line)"/>`;
    svg += [0, ymax / 2, ymax].map(v => `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    let k = 0;
    s.phases.forEach((ph, pi) => {
      if (pi > 0) svg += `<line x1="${x(k) - (W - L - Rr) / maxN / 2}" y1="${top}" x2="${x(k) - (W - L - Rr) / maxN / 2}" y2="${top + PH}" stroke="var(--c-ink-3)" stroke-dasharray="4 4"/>`;
      svg += `<text x="${x(k)}" y="${top + 12}" style="font-weight:700">${esc(ph.label)}</text>`;
      const pts = ph.data.map((v, j) => [x(k + j), y(v)]);
      svg += `<polyline fill="none" stroke="var(--c-primary)" stroke-width="2" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
      svg += pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--c-surface)" stroke="var(--c-primary)" stroke-width="2"/>`).join('');
      k += ph.data.length;
    });
  });
  const desc = it.series.map(s => `${s.name}: ` + s.phases.map(p => `${p.label} evresi ${p.data.join(', ')}`).join('; ')).join('. ');
  return `<figure style="margin:0"><div class="scroll" tabindex="0" role="group" aria-label="Grafik"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(it.yLabel + '. ' + desc)}">${svg}</svg></div><figcaption class="small muted">Dikey eksen: ${esc(it.yLabel)}. Yatay eksen: oturumlar. Veriler alıştırma için hazırlandı.</figcaption>
  <details class="small"><summary style="cursor:pointer">Verileri tablo olarak gör</summary><p>${esc(desc)}</p></details></figure>`;
}

// ---- Yöntem seçici
register('yontem-sec', async (out) => {
  out.title = 'Yöntem seçici';
  const f = await field(); const S = f.reference.selector;
  const st = (await getKV('selector', null)) || { skill: S.skills[0].id, level: S.levels[0].id, setting: S.settings[0].id };
  const sel = (name, list, v) => `<label class="f" for="${name}">${{ skill: 'Hedef beceri', level: 'Öğrencinin performans düzeyi', setting: 'Ortam' }[name]}</label><select id="${name}" style="margin-bottom:var(--s-3)">${list.map(x => `<option value="${x.id}" ${x.id === v ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`;
  out.body = `<div class="read"><h1>Hangi yöntemle öğretmeli?</h1><p class="lead">Seçimlerine göre uygun yöntemler gerekçesiyle sıralanır. Bu bir öneridir, kesin karar değil; öğrencinin verisi ve ekip kararı belirleyicidir.</p>
    <div class="panel">${sel('skill', S.skills, st.skill)}${sel('level', S.levels, st.level)}${sel('setting', S.settings, st.setting)}<p class="small muted" id="hint"></p></div><div id="res"></div></div>`;
  out.after = m => {
    const draw = () => {
      const v = { skill: m.querySelector('#skill').value, level: m.querySelector('#level').value, setting: m.querySelector('#setting').value };
      putKV('selector', v);
      const sk = S.skills.find(s => s.id === v.skill);
      m.querySelector('#hint').textContent = sk.hint || '';
      const rules = S.rules.filter(r => r.skill === v.skill && r.level === v.level && (r.setting === v.setting || r.setting === '*'));
      const specific = rules.filter(r => r.setting === v.setting);
      const recs = []; for (const r of [...specific, ...rules.filter(r => r.setting === '*')]) for (const x of r.recommend) if (!recs.some(y => y.method === x.method)) recs.push(x);
      m.querySelector('#res').innerHTML = recs.length ? `<section class="sect"><h2>Önerilen yöntemler</h2><ol class="vsteps">${recs.map(rc => {
        const me = S.methods.find(x => x.id === rc.method) || { name: rc.method };
        const card = f.reference.methodCards.find(c => c.id === rc.method);
        const tl = topicLinks(me.topics);
        return `<li><b>${esc(me.name)}</b>${me.evidence ? `<span class="small muted"> · Kanıt düzeyi ${esc(me.evidence)}</span>` : ''}<p style="margin:var(--s-1) 0">${esc(rc.why)}</p><p class="small muted">${esc(me.summary || '')}</p><div class="row">${card ? link('yontem', { id: card.id }, 'Yöntem kartı', 'btn sm') : ''}${tl ? `<span class="small">Konusu: ${tl}</span>` : ''}</div></li>`;
      }).join('')}</ol></section>` : `<p class="note info">Bu birleşim için kayıtlı bir öneri yok. Ortamı "Bire bir" seçerek genel önerileri görebilirsin.</p>`;
    };
    m.querySelectorAll('select').forEach(s => s.onchange = draw);
    draw();
  };
});

register('basvuru', async (out) => {
  out.title = 'Yöntem kartları';
  const f = await field();
  const cards = [...f.reference.methodCards].sort((a, b) => compareTr(a.name, b.name));
  out.body = `<ul class="list">${cards.map(c => `<li>${link('yontem', { id: c.id }, `<span class="grow"><span class="t">${esc(c.name)}</span><span class="s">${esc(c.when)}</span></span>${icon('chev')}`)}</li>`).join('')}</ul>`;
});
register('yontem', async (out, p) => {
  const f = await field();
  const c = f.reference.methodCards.find(x => x.id === p.id);
  out.title = c ? c.name : 'Yöntem';
  if (!c) { out.body = '<p>Kart bulunamadı.</p>'; return; }
  out.body = `<article class="prose"><h1>${esc(c.name)}</h1><p class="lead">${esc(c.when)}</p>
    <h2>Adımlar</h2><ol class="vsteps">${c.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <h2>Veri tutma</h2><p>${esc(c.data)}</p>
    <h2>Sık yapılan hatalar</h2><ul>${c.pitfalls.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    ${c.topics?.length ? `<h2>Konuyu öğren</h2><p>${topicLinks(c.topics)}</p>` : ''}</article>`;
});

register('kontrol-listeleri', async (out) => {
  out.title = 'Kontrol listeleri';
  const f = await field();
  const saved = await getKV('checklists', { v: {} });
  out.body = `<div class="read">${f.reference.checklists.map(cl => `<section class="sect"><div class="row"><h2 style="margin:0">${esc(cl.title)}</h2><span class="spacer"></span><button class="btn sm" data-reset="${cl.id}">Temizle</button></div>
    ${cl.items.map((it, j) => `<label class="check"><input type="checkbox" data-cl="${cl.id}" data-j="${j}" ${saved.v[cl.id + ':' + j] ? 'checked' : ''}><span>${esc(it)}</span></label>`).join('')}</section>`).join('')}</div>`;
  out.after = m => {
    m.querySelectorAll('[data-cl]').forEach(c => c.onchange = async () => { saved.v[c.dataset.cl + ':' + c.dataset.j] = c.checked; await putKV('checklists', saved); });
    m.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => { for (const k of Object.keys(saved.v)) if (k.startsWith(b.dataset.reset + ':')) delete saved.v[k]; await putKV('checklists', saved); render(); });
  };
});

register('sozluk', async (out) => {
  out.title = 'Terim sözlüğü';
  const map = new Map();
  for (const [tid, m] of Object.entries(ctx.topicMeta)) for (const c of m.concepts) { const k = fold(c); if (!map.has(k)) map.set(k, { c, tid }); }
  const list = [...map.values()].sort((a, b) => compareTr(a.c, b.c));
  out.body = `<div class="read"><label class="f" for="sf">Terimlerde ara</label><input type="search" id="sf" autocomplete="off"><p class="small muted" id="sn" role="status" style="margin:var(--s-2) 0 0"></p><ul class="list" id="sl" style="margin-top:var(--s-3)"></ul></div>`;
  out.after = m => {
    const draw = () => {
      const q = fold(m.querySelector('#sf').value.trim());
      const rows = list.filter(x => !q || fold(x.c).includes(q));
      m.querySelector('#sn').textContent = `${rows.length.toLocaleString('tr-TR')} terim${rows.length > 300 ? '; ilk 300 tanesi listeleniyor, gerisi için aramaya yaz' : ''}`;
      m.querySelector('#sl').innerHTML = rows.slice(0, 300).map(x => `<li>${link('konu', { id: x.tid }, `<span class="grow"><span class="t">${esc(x.c)}</span><span class="s">${esc(ctx.topicMeta[x.tid].ess)}</span></span>`)}</li>`).join('') || `<li><p class="muted" style="padding:var(--s-3)">Bu terim sözlükte yok. Üstteki aramayı deneyebilirsin.</p></li>`;
    };
    m.querySelector('#sf').oninput = draw; draw();
  };
});

register('ilk30', async (out) => {
  out.title = 'İlk 30 gün';
  const f = await field();
  const saved = await getKV('first30', { v: {} });
  out.body = `<div class="read"><h1>Göreve başladığın ilk ay</h1>${PRIV}${f.reference.first30.map(w => `<section class="sect"><h2>${esc(w.title)}</h2>${w.tasks.map((t, j) => `<div class="panel" style="margin-bottom:var(--s-3)"><label class="check"><input type="checkbox" data-k="${w.week}:${j}" ${saved.v[w.week + ':' + j] ? 'checked' : ''}><span><b>${esc(t.title)}</b></span></label><ol>${t.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>${t.topics?.length ? `<p class="small">${topicLinks(t.topics)}</p>` : ''}</div>`).join('')}</section>`).join('')}</div>`;
  out.after = m => m.querySelectorAll('[data-k]').forEach(c => c.onchange = async () => { saved.v[c.dataset.k] = c.checked; await putKV('first30', saved); });
});

// ---- Braille: noktalardan çizilen hücreler (tablo field.json > braille)
export function brailleCell(dots, label, flag) {
  const pos = { 1: [0, 0], 2: [0, 1], 3: [0, 2], 4: [1, 0], 5: [1, 1], 6: [1, 2] };
  const on = new Set(dots || []);
  const circles = Object.entries(pos).map(([n, [x, y]]) => `<circle cx="${8 + x * 14}" cy="${8 + y * 14}" r="${on.has(+n) ? 5 : 2.2}" class="${on.has(+n) ? 'bd on' : 'bd'}"/>`).join('');
  const name = (dots && dots.length) ? 'noktalar ' + dots.join('-') : 'boş hücre';
  return `<figure class="bcell${flag ? ' unsure' : ''}"><svg viewBox="0 0 30 44" width="30" height="44" role="img" aria-label="${esc((label ? label + ', ' : '') + name)}">${circles}</svg>${label != null ? `<figcaption><b>${esc(label)}</b><span>${dots && dots.length ? dots.join('') : '·'}</span></figcaption>` : ''}</figure>`;
}
const B_UNSURE = new Set();
function brailleText(B, text) {
  const cells = []; let inNum = false; let qOpen = false;
  for (const ch of text) {
    if (/[0-9]/.test(ch)) {
      if (!inNum) { cells.push({ d: B.number, l: 'sayı', u: true }); inNum = true; }
      cells.push({ d: B.letters[B.digits[ch]], l: ch }); continue;
    }
    inNum = false;
    if (ch === ' ') { cells.push({ d: [], l: ' ' }); continue; }
    const low = ch.toLocaleLowerCase('tr');
    const ACC = { 'â': 'a', 'î': 'i', 'û': 'u' };
    if (B.accent && ACC[low]) { if (low !== ch) cells.push({ d: B.capital, l: 'büyük' }); cells.push({ d: B.accent, l: 'düzeltme' }); cells.push({ d: B.letters[ACC[low]], l: ch }); continue; }
    if (B.letters[low]) {
      if (low !== ch) cells.push({ d: B.capital, l: 'büyük' });
      cells.push({ d: B.letters[low], l: ch }); continue;
    }
    if (ch === '"' && B.quote) { qOpen = !qOpen; cells.push({ d: qOpen ? B.quote.open : B.quote.close, l: qOpen ? '“' : '”' }); continue; }
    if (B.punct[ch]) { cells.push({ d: B.punct[ch], l: ch, u: B_UNSURE.has(ch) }); continue; }
    cells.push({ d: null, l: ch, x: true });
  }
  return cells;
}
register('braille', async (out) => {
  out.title = 'Braille';
  const B = (await field()).braille;
  const L = Object.keys(B.letters);
  out.body = `<div class="read"><p class="eyebrow">Hızlı başvuru</p><h1>Türkçe Braille</h1>
    <p class="lead">Altı noktalı hücre: sol sütun yukarıdan aşağı 1-2-3, sağ sütun 4-5-6. Dolu daireler kabartmalı noktaları gösterir.</p>
    <div class="note info"><b>Kaynak.</b> Harfler ve işaretler World Braille Usage 2013'ün Türkçe bölümüyle karşılaştırıldı ve birebir tutuyor. Büyük harf, eğik yazı ve â, î, û için kullanılan düzeltme işareti MEB'in Görme Engellilere Okuma Yazma Öğretim Kılavuzu'ndan doğrulandı. Matematik işaretleri tabloya alınmadı; ayrıntısı en altta.</div>
    <section class="sect"><h2>Harfler</h2><div class="bgrid">${L.map(k => brailleCell(B.letters[k], k)).join('')}</div></section>
    <section class="sect"><h2>İşaretler ve rakamlar</h2><div class="bgrid">${brailleCell(B.capital, 'büyük harf')}${B.allcaps ? brailleCell(B.allcaps.slice(0, 1), 'tümü büyük (iki kez)') : ''}${B.accent ? brailleCell(B.accent, 'düzeltme (â î û)') : ''}${B.emphasis ? brailleCell(B.emphasis, 'eğik / koyu yazı') : ''}${brailleCell(B.number, 'sayı işareti')}${Object.entries(B.punct).map(([k, d]) => brailleCell(d, k, B_UNSURE.has(k))).join('')}${B.quote ? brailleCell(B.quote.open, 'tırnak açma') + brailleCell(B.quote.close, 'tırnak kapama') : ''}</div>
      <p class="small muted" style="margin-top:var(--s-3)">Rakamlar sayı işaretinden sonra a-j harfleriyle yazılır: 1 = a, 2 = b … 0 = j.</p></section>
    <section class="sect"><h2>Metni hücrelere çevir</h2><label class="f" for="bt">Yazı (en çok 60 karakter)</label><input type="text" id="bt" maxlength="60" autocomplete="off" value="Ali 3 elma aldı.">
      <div class="bgrid line" id="bo" aria-live="polite" style="margin-top:var(--s-3)"></div><p class="small muted" id="bx"></p></section>
    <section class="sect"><h2>Kendini dene</h2><p class="muted">Hücreye bakıp harfi seç.</p><div id="bq"></div></section>
    <section class="sect"><h2>Kaynak ve belirsizlikler</h2><ul>${B.sources.map(s => `<li>${esc(s.name)}</li>`).join('')}</ul><details><summary style="cursor:pointer;font-weight:600">Açık kalan ${B.unsure.length} nokta</summary><ul>${B.unsure.map(s => `<li>${esc(s)}</li>`).join('')}</ul></details></section></div>`;
  out.after = m => {
    const draw = () => {
      const cells = brailleText(B, m.querySelector('#bt').value);
      m.querySelector('#bo').innerHTML = cells.map(c => c.x ? `<figure class="bcell miss"><span>${esc(c.l)}</span><figcaption>tabloda yok</figcaption></figure>` : brailleCell(c.d, c.l === ' ' ? 'boşluk' : c.l, c.u)).join('');
      const miss = [...new Set(cells.filter(c => c.x).map(c => c.l))];
      m.querySelector('#bx').textContent = miss.length ? `Tabloda olmayan karakterler: ${miss.join(' ')}. Bunlar kaynaklarda doğrulanamadığı için çizilmedi.` : '';
    };
    m.querySelector('#bt').oninput = draw; draw();
    let score = 0, n = 0;
    const ask = () => {
      const pool = shuffle(L.slice()); const ans = pool[0]; const opts = shuffle(pool.slice(0, 5));
      m.querySelector('#bq').innerHTML = `<div class="row" style="gap:var(--s-4);align-items:center">${brailleCell(B.letters[ans], null)}<div class="row">${opts.map(o => `<button class="btn" data-b="${esc(o)}">${esc(o)}</button>`).join('')}</div></div><p class="small" id="bs" aria-live="polite">${n ? `${n} sorudan ${score} doğru.` : ''}</p>`;
      m.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
        n++; const ok = b.dataset.b === ans; if (ok) score++;
        m.querySelector('#bs').textContent = (ok ? 'Doğru. ' : `Bu hücre "${ans}" (noktalar ${B.letters[ans].join('-')}). `) + `${n} sorudan ${score} doğru.`;
        m.querySelectorAll('[data-b]').forEach(x => x.disabled = true);
        const nx = document.createElement('button'); nx.className = 'btn primary sm'; nx.textContent = 'Sonraki'; nx.onclick = ask; m.querySelector('#bs').after(nx); nx.focus();
      });
    };
    ask();
  };
});
