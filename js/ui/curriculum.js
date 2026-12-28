// Müfredat, ders ekranı ve ders yönetimi (ekle, gizle, dönem değiştir).
import { register, esc, icon, link, seg, onSeg, render, toast, ring, barHTML, confirmBox, autosave } from './core.js';
import { ctx, courseSem, isHidden, saveSettings, courseMastery, topicMastery, tstate, topicTitle, loadCourse, saveNote } from '../ctx.js';
import { compareTr, plural } from '../lib/tr.js';

const TAGS = { MB: 'Meslek bilgisi', AE: 'Alan eğitimi', GK: 'Genel kültür' };
let view = 'donem';

const empty = c => !c.nt && !c.related.length && c.kind !== 'ozel';
function courseRow(c, showTag = true) {
  const m = c.nt ? courseMastery(c.id) : null;
  const st = c.nt ? `${plural(c.nt, 'konu')} · ${plural(c.nq, 'soru')}` : c.kind === 'ozel' ? 'Senin eklediğin ders' : c.related.length ? `Diğer derslerde ${plural(c.related.length, 'konu')}` : 'İçeriği henüz eklenmedi';
  const sub = (showTag && TAGS[c.tag] ? TAGS[c.tag] + ' · ' : '') + st;
  if (empty(c)) return `<li><div class="item dim"><span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${sub}</span></span></div></li>`;
  return `<li>${link('ders', { id: c.id }, `${c.nt ? ring(m || 0) : `<div class="ring" style="--p:0" aria-hidden="true"><span></span></div>`}<span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${sub}</span></span>${icon('chev')}`)}</li>`;
}
/** İçeriği olanlar önce; içeriksizler listenin sonunda, oksuz ve soluk */
const rows = (list, showTag) => list.filter(c => !empty(c)).map(c => courseRow(c, showTag)).join('') + list.filter(empty).map(c => courseRow(c, showTag)).join('');

register('mufredat', async (out) => {
  out.title = 'Müfredat';
  const all = Object.values(ctx.courses).filter(c => !isHidden(c.id));
  const core = all.filter(c => c.kind === 'zorunlu' || c.kind === 'ozel');
  const done = Object.values(ctx.topicState).filter(t => t.status === 'done' && ctx.topicMeta[t.id]).length;
  const total = Object.keys(ctx.topicMeta).length || 1;
  let html = `<section class="hero"><h1>Dört yıl, sekiz dönem</h1>
    <p class="muted">${done} / ${total} konu bitti.</p>${barHTML(done / total * 100, 'Müfredat ilerlemesi')}
    <div style="margin-top:var(--s-4)">${seg('Görünüm', [['donem', 'Dönem'], ['alan', 'Alan'], ['yol', 'Yollar'], ['kitaplik', 'Kitaplık']], view)}</div></section>`;
  if (view === 'donem') {
    html += '<div class="sems">';
    for (let s = 1; s <= 8; s++) {
      const list = core.filter(c => courseSem(c) === s).sort((a, b) => (b.nt > 0) - (a.nt > 0) || compareTr(a.title, b.title));
      if (!list.length) continue;
      html += `<section class="sem"><h2>${Math.ceil(s / 2)}. sınıf · ${s}. yarıyıl</h2><ul class="list">${rows(list, true)}</ul></section>`;
    }
    html += '</div>';
  } else if (view === 'alan') {
    for (const tag of ['AE', 'MB', 'GK']) {
      const list = core.filter(c => c.tag === tag).sort((a, b) => (b.nt > 0) - (a.nt > 0) || compareTr(a.title, b.title));
      html += `<section class="sect"><h2 class="sub">${TAGS[tag]}</h2><ul class="list">${rows(list, false)}</ul></section>`;
    }
  } else if (view === 'yol') {
    html += `<p class="read muted">Altı uzmanlık yolu, alan eğitimi seçmelilerinden oluşur. Kendi yolunu seçersen günlük planda yeni konular bir yoldan, bir genel sıradan gelir.</p>`;
    for (const [tk, name] of Object.entries(ctx.index.tracks)) {
      const list = all.filter(c => c.track === tk).sort((a, b) => (b.nt > 0) - (a.nt > 0) || compareTr(a.title, b.title));
      html += `<section class="sect"><div class="row"><h2 class="sub" style="margin:0">${esc(name)}</h2><span class="spacer"></span>${ctx.settings.track === tk ? '<span class="small muted">Senin yolun</span><button class="btn sm" data-track="">Kaldır</button>' : `<button class="btn sm" data-track="${tk}">Yolum yap</button>`}</div><ul class="list" style="margin-top:var(--s-2)">${rows(list, true)}</ul></section>`;
    }
  } else {
    const list = all.filter(c => c.kind === 'kitaplik').sort((a, b) => compareTr(a.title, b.title));
    html += `<p class="read muted">Meslek bilgisi seçmelileri. İçeriği olan derslerdeki yakın konulara buradan da ulaşabilirsin.</p><ul class="list">${rows(list, false)}</ul>`;
  }
  const hidden = Object.values(ctx.courses).filter(c => isHidden(c.id));
  html += `<section class="sect"><div class="row">${link('ders-yonet', {}, `${icon('settings')} Dersleri düzenle`, 'btn')}${hidden.length ? `<span class="small muted">${plural(hidden.length, 'ders')} gizli</span>` : ''}</div></section>`;
  out.body = html;
  out.after = m => {
    onSeg(m, 'Görünüm', v => { view = v; render(); });
    m.querySelectorAll('[data-track]').forEach(b => b.onclick = async () => {
      const tk = b.dataset.track;
      await saveSettings({ track: tk });
      toast(tk ? 'Uzmanlık yolun kaydedildi.' : 'Uzmanlık yolu seçimin kaldırıldı.'); render();
    });
  };
});

register('ders', async (out, p) => {
  const c = ctx.courses[p.id];
  if (!c) { out.title = 'Ders'; out.body = '<p>Ders bulunamadı.</p>'; return; }
  out.title = c.title;
  await loadCourse(c.id);
  const sem = courseSem(c);
  const prereqs = [...new Set(c.units.flatMap(u => u.topics).flatMap(t => ctx.topicMeta[t].prereq).filter(x => ctx.topicMeta[x] && ctx.topicMeta[x].c !== c.id))];
  const missing = prereqs.filter(x => tstate(x).status === 'new');
  let html = `<section class="hero"><p class="eyebrow">${c.note ? 'ÖABT hazırlığı · ' : sem ? `${Math.ceil(sem / 2)}. sınıf · ${sem}. yarıyıl · ` : c.track ? esc(ctx.index.tracks[c.track] || 'Seçmeli') + ' · ' : ''}${TAGS[c.tag] || ''}</p>
    <h1>${esc(c.title)}</h1>${c.note ? `<p class="muted read">${esc(c.note)}</p>` : ''}`;
  if (c.nt) {
    const m = courseMastery(c.id) || 0;
    const done = c.units.flatMap(u => u.topics).filter(t => tstate(t).status === 'done').length;
    const all = c.units.flatMap(u => u.topics);
    const nextT = all.find(t => tstate(t).status !== 'done');
    html += `<div class="row" style="margin-top:var(--s-3)">${ring(m)}<span>${done} / ${c.nt} konu bitti · ustalık ${m}/100</span></div>
      <div class="row" style="margin-top:var(--s-4)">${nextT ? link('konu', { id: nextT }, `${icon('play')} Sıradaki konu: ${esc(topicTitle(nextT))}`, 'btn primary') : ''}${link('sinav', { mode: 'ders', course: c.id }, `${icon('doc')} Ders sınavı (20 soru)`, nextT ? 'btn' : 'btn primary')}</div>
      <p class="small" style="margin:var(--s-3) 0 0">${link('sinav', { mode: 'karisik', course: c.id }, 'Bu dersten 10 karışık soru çöz', 'lnk')}</p></section>`;
    if (missing.length) html += `<div class="note info"><p style="margin:0"><b>Önce şu konulara bakman iyi olur.</b> Bu dersin bazı konuları bunlara dayanıyor; kilit yok, istediğin sırayla ilerleyebilirsin.</p><ul class="list" style="margin-top:var(--s-2)">${missing.map(x => `<li>${link('konu', { id: x }, `<span class="grow"><span class="t">${esc(topicTitle(x))}</span></span>${icon('chev')}`)}</li>`).join('')}</ul></div>`;
    for (const u of c.units) {
      html += `<section class="sect"><h2 class="sub">${esc(u.title)}</h2><ul class="list">${u.topics.map(t => {
        const st = tstate(t); const ms = topicMastery(t);
        return `<li>${link('konu', { id: t }, `<span class="grow"><span class="t">${esc(topicTitle(t))}</span><span class="s">${st.status === 'done' ? 'Bitti' : st.status === 'started' ? 'Başlandı' : st.placement === 'biliyor' ? 'Atlanabilir (seviye belirlemede bildin)' : 'Yeni'}${ms.score ? ` · ustalık ${ms.score}` : ''}</span></span>${icon('chev')}`)}</li>`;
      }).join('')}</ul></section>`;
    }
  } else {
    html += c.kind === 'ozel'
      ? `</section><div class="read"><p>Bu dersi sen ekledin. Ders notlarını buraya yazabilirsin; notların aramada da çıkar.</p><label class="f" for="cn">Ders notların</label><textarea id="cn" rows="10">${esc(ctx.notes['ders:' + c.id]?.text || '')}</textarea><p class="small muted">Öğrenci adı yazacaksan takma ad kullan.</p></div>`
      : `</section><div class="read"><p>Bu dersin konu anlatımı henüz eklenmedi.${c.related.length ? ' Kapsamına giren konular başka derslerde; aşağıda listelendi.' : ''} İstersen dersi gizleyebilirsin.</p></div>`;
  }
  if (c.related.length) html += `<section class="sect"><h2 class="sub">Bu derse yakın konular</h2><p class="small muted">Başka derslere yerleşmiş ama bu dersin kapsamına giren konular.</p><ul class="list">${c.related.map(t => `<li>${link('konu', { id: t }, `<span class="grow"><span class="t">${esc(topicTitle(t))}</span><span class="s">${esc(ctx.courses[ctx.topicMeta[t].c]?.title || '')}</span></span>${icon('chev')}`)}</li>`).join('')}</ul></section>`;
  html += `<section class="sect"><button class="btn quiet" id="hide">${isHidden(c.id) ? 'Dersi göster' : 'Bu dersi gizle'}</button></section>`;
  out.body = html;
  out.after = m => {
    const cn = m.querySelector('#cn');
    if (cn) autosave(cn, v => saveNote('ders:' + c.id, v, { kind: 'ders', ref: c.id, title: c.title }));
    m.querySelector('#hide').onclick = async () => {
      const h = new Set(ctx.settings.hidden || []);
      h.has(c.id) ? h.delete(c.id) : h.add(c.id);
      await saveSettings({ hidden: [...h] });
      toast(h.has(c.id) ? 'Ders gizlendi. Müfredat > Dersleri düzenle bölümünden geri açabilirsin.' : 'Ders yeniden görünüyor.');
      render();
    };
  };
});

register('ders-yonet', async (out) => {
  out.title = 'Dersleri düzenle';
  const deleted = ctx.index.courses.filter(c => (ctx.settings.deleted || []).includes(c.id));
  const list = Object.values(ctx.courses).filter(c => c.kind === 'zorunlu' || c.kind === 'ozel' || isHidden(c.id)).sort((a, b) => (courseSem(a) || 9) - (courseSem(b) || 9) || compareTr(a.title, b.title));
  out.body = `<div class="read"><p>Üniversiteden üniversiteye dersler ve dönemleri değişebilir. Burada dersleri gizleyebilir, silebilir, dönemini değiştirebilir ya da kendi dersini ekleyebilirsin.</p></div>
  <section class="sect panel"><h2 class="sub">Ders ekle</h2>
    <label class="f" for="nt">Ders adı</label><input type="text" id="nt" maxlength="90">
    <div class="row" style="margin-top:var(--s-3)"><div style="flex:1"><label class="f" for="ns">Yarıyıl</label><select id="ns">${[1, 2, 3, 4, 5, 6, 7, 8].map(s => `<option value="${s}">${s}. yarıyıl</option>`).join('')}</select></div>
    <div style="flex:1"><label class="f" for="ng">Tür</label><select id="ng"><option value="AE">Alan eğitimi</option><option value="MB">Meslek bilgisi</option><option value="GK">Genel kültür</option></select></div></div>
    <button class="btn primary" id="add" style="margin-top:var(--s-3)">Ekle</button>
    <p class="small muted">Eklediğin derste şimdilik kendi notlarını tutabilirsin; uygulamanın soru ve kartları yalnız hazır derslerde.</p></section>
  <section class="sect"><ul class="list">${list.map(c => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${TAGS[c.tag] || ''}${c.kind === 'ozel' ? ' · senin eklediğin' : ''}</span></span>
    <label class="sr" for="s-${c.id}">${esc(c.title)} yarıyılı</label><select id="s-${c.id}" data-sem="${c.id}" style="width:auto">${courseSem(c) ? '' : '<option value="" selected>Yok</option>'}${[1, 2, 3, 4, 5, 6, 7, 8].map(s => `<option value="${s}" ${courseSem(c) === s ? 'selected' : ''}>${s}.</option>`).join('')}</select>
    <button class="btn sm" data-hide="${c.id}">${isHidden(c.id) ? 'Göster' : 'Gizle'}</button>
    <button class="btn sm danger-text" data-del="${c.id}" aria-label="${esc(c.title)} dersini sil">Sil</button></div></li>`).join('')}</ul></section>
  ${deleted.length ? `<section class="sect"><h2 class="sub">Silinen dersler</h2><p class="small muted">Sildiğin hazır dersleri buradan geri getirebilirsin. Çalışma kayıtların silinmedi; ders geri gelince ilerlemen yerinde olur.</p><ul class="list">${deleted.map(c => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(c.title)}</span></span><button class="btn sm" data-restore="${c.id}">Geri getir</button></div></li>`).join('')}</ul></section>` : ''}`;
  out.after = m => {
    let adding = false;
    m.querySelector('#add').onclick = async () => {
      if (adding) return;
      const t = m.querySelector('#nt').value.trim().replace(/\s+/g, ' ');
      if (!t) { toast('Ders adını yaz.'); m.querySelector('#nt').focus(); return; }
      if (Object.values(ctx.courses).some(c => compareTr(c.title, t) === 0)) { toast('Bu adda bir ders zaten var.'); m.querySelector('#nt').focus(); return; }
      adding = true;
      const id = 'ozel-' + Date.now().toString(36);
      const sem = +m.querySelector('#ns').value;
      const cc = [...(ctx.settings.customCourses || []), { id, title: t, sem, year: Math.ceil(sem / 2), tag: m.querySelector('#ng').value }];
      await saveSettings({ customCourses: cc }); toast('Ders eklendi.'); render();
    };
    m.querySelectorAll('[data-sem]').forEach(s => s.onchange = async () => {
      await saveSettings({ semOverride: { ...(ctx.settings.semOverride || {}), [s.dataset.sem]: +s.value || undefined } }); toast('Dönem güncellendi.');
    });
    m.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const id = b.dataset.del; const c = ctx.courses[id]; if (!c) return;
      const own = c.kind === 'ozel';
      const msg = own
        ? `"${esc(c.title)}" dersini silmek istiyor musun? Eklediğin ders listeden kalkar. Bu derse yazdığın notlar Notlarım ekranında kalır.`
        : `"${esc(c.title)}" dersini silmek istiyor musun? Ders müfredattan, günlük plandan, tekrardan, sınavlardan ve aramadan kalkar. Çalışma kayıtların silinmez; dersi bu ekrandaki "Silinen dersler" bölümünden geri getirebilirsin.`;
      if (!(await confirmBox(msg, 'Sil', 'Vazgeç', { title: 'Dersi sil' }))) return;
      if (own) await saveSettings({ customCourses: (ctx.settings.customCourses || []).filter(x => x.id !== id) });
      else await saveSettings({ deleted: [...new Set([...(ctx.settings.deleted || []), id])], hidden: (ctx.settings.hidden || []).filter(x => x !== id) });
      toast('Ders silindi.'); render();
    });
    m.querySelectorAll('[data-restore]').forEach(b => b.onclick = async () => {
      await saveSettings({ deleted: (ctx.settings.deleted || []).filter(x => x !== b.dataset.restore) }); toast('Ders geri geldi.'); render();
    });
    m.querySelectorAll('[data-hide]').forEach(b => b.onclick = async () => {
      const h = new Set(ctx.settings.hidden || []); const id = b.dataset.hide;
      h.has(id) ? h.delete(id) : h.add(id); await saveSettings({ hidden: [...h] }); render();
    });
  };
});
