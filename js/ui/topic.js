// Konu ekranı: üç derinlik, on iki parça, mini sınav, kartlar, not.
import { register, esc, icon, link, seg, onSeg, render, toast, sheet, smooth, autosave } from './core.js';
import { ctx, loadTopic, tstate, setTopicState, introduceCards, recordAttempt, saveNote, topicTitle, topicMastery, getQuestion } from '../ctx.js';
import { missingPrereqs } from '../engine/planner.js';
import { mountQuestion } from './question.js';
import { planProg, advance } from './today.js';
import { speakButton, mountPlayer } from './speak.js';
import { topicPDF, fileName } from '../lib/pdf.js';
import { saveFile, prepareSave } from '../lib/save.js';
import { band } from '../engine/mastery.js';

const EVID = {
  'güçlü': ['ok', 'Kanıt düzeyi güçlü', 'Çok sayıda iyi tasarlanmış çalışma ve sistematik derlemelerle desteklenir.'],
  'sınırlı': ['warn', 'Kanıt düzeyi sınırlı', 'Umut verici ama çalışma sayısı az ya da sonuçlar karışık; veriyle izleyerek kullan.'],
  'yok': ['bad', 'Kanıtı yok', 'Etkisi gösterilmemiş ya da zararlı olabilecek bir uygulama; ailelere bu yönde bilgi ver.'],
};

// Uzun anlatım: boş satır paragraf ayırır; '- ' satırları madde, '1. ' satırları adım listesi olur.
function rich(text) {
  return String(text || '').split(/\n\s*\n/).map(block => {
    const lines = block.split('\n').map(x => x.trim()).filter(Boolean);
    if (lines.length && lines.every(x => /^[-•] /.test(x))) return `<ul>${lines.map(x => `<li>${esc(x.slice(2))}</li>`).join('')}</ul>`;
    // Tek satırlık "7. maddeye göre…" gibi paragraflar liste sayılmaz: en az iki satır ve ardışık numara gerekir.
    if (lines.length > 1 && lines.every((x, i) => { const m = x.match(/^(\d+)[.)] /); return m && (i === 0 || +m[1] === +lines[i - 1].match(/^(\d+)/)[1] + 1); })) return `<ol>${lines.map(x => `<li>${esc(x.replace(/^\d+[.)] /, ''))}</li>`).join('')}</ol>`;
    return lines.map(x => /^[-•] /.test(x) ? `<p class="li">${esc(x.slice(2))}</p>` : `<p>${esc(x)}</p>`).join('');
  }).join('');
}
const KIND = { ornek: 'Çözümlü örnek', hata: 'Sık yapılan hatalar', adim: 'Adım adım', karar: 'Karar noktası', arastirma: 'Araştırma ne diyor' };
function bodyHTML(b) {
  if (b.k && KIND[b.k]) return `<div class="bx bx-${b.k}"><p class="bx-l">${KIND[b.k]}</p><h3>${esc(b.h)}</h3>${rich(b.t)}</div>`;
  return `<h3>${esc(b.h)}</h3>${rich(b.t)}`;
}

function visualHTML(v) {
  if (!v || !v.rows || !v.rows.length) return '';
  let inner;
  if (v.type === 'table') inner = `<div class="scroll" tabindex="0" role="group" aria-label="${esc(v.title || 'Tablo')}"><table class="vtable"><thead><tr>${v.rows[0].map(c => c ? `<th scope="col">${esc(c)}</th>` : '<td></td>').join('')}</tr></thead><tbody>${v.rows.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  else inner = `<ol class="vsteps">${v.rows.map(r => { const cells = r.filter(x => x !== '' && !/^\d+$/.test(String(x))); return `<li>${cells.length > 1 ? `<b>${esc(cells[0])}</b> ${esc(cells.slice(1).join(' · '))}` : esc(cells[0] || r.join(' '))}</li>`; }).join('')}</ol>`;
  return `<figure style="margin:0"><figcaption class="small muted" style="margin-bottom:var(--s-2)">${esc(v.title || '')}</figcaption>${inner}</figure>`;
}
const pairHTML = e => `<div class="pair"><div class="yes"><b>${icon('check')} Örnek</b>${esc(e.good)}</div><div class="no"><b>${icon('x')} Örnek değil</b>${esc(e.bad)}</div></div><p class="small">${esc(e.why)}</p>`;

register('konu', async (out, p) => {
  const t = await loadTopic(p.id);
  if (!t) { out.title = 'Konu'; out.body = '<p>Konu bulunamadı.</p>'; return; }
  out.title = t.title;
  out.prog = planProg(p);
  const st = tstate(t.id);
  const depth = p.depth || st.depth || (st.status === 'done' ? 'hatirlat' : 'ogret');
  await setTopicState(t.id, { status: st.status === 'new' ? 'started' : st.status, openedAt: Date.now(), startedAt: st.startedAt || Date.now(), depth });
  const course = ctx.courses[t.course];
  const miss = missingPrereqs(t, ctx.topicState).filter(x => ctx.topicMeta[x]); // silinen dersin konusu önerilmez
  const ms = topicMastery(t.id);
  const note = ctx.notes['not:' + t.id];
  const expl = ctx.notes['aciklama:' + t.id];
  let marked = !!ctx.notes['isaret:' + t.id];
  const depths = [['hatirlat', 'Hatırlat · 1 dk'], ['ogret', 'Öğret'], ...(t.deep ? [['derinles', 'Derinleş']] : [])];
  const D = depth === 'derinles' && !t.deep ? 'ogret' : depth;
  const full = D !== 'hatirlat';
  const sec = (id, title, html) => html ? `<section class="sect" id="${id}"><h2>${title}</h2>${html}</section>` : '';
  const ev = t.evidence && EVID[t.evidence];

  let body = `<article class="prose">
    <p class="eyebrow">${link('ders', { id: t.course }, esc(course?.title || ''), 'lnk')}</p>
    <h1>${esc(t.title)}</h1>
    <p class="meta">${[ev ? ev[1] : '', `Ustalık ${ms.score}${ms.score ? '' : ' · ' + band(ms.score).label.toLocaleLowerCase('tr')}`, ].filter(Boolean).join(' · ')}<span id="mk">${marked ? ' · İşaretli' : ''}</span></p>
    ${p.reteach ? `<div class="note" style="margin-top:var(--s-4)"><b>Yeniden öğrenme.</b> Bu konuda emin olduğun bir cevap yanlış çıktı. Anlatımı baştan oku, karıştırılanlar bölümüne özellikle bak, sonra mini sınavı çöz.</div>` : ''}
    ${miss.length ? `<div class="note info" style="margin-top:var(--s-4)"><p style="margin:0"><b>Önce ${miss.length > 1 ? 'şu ' + miss.length + ' konuya' : 'şu konuya'} bakman iyi olur.</b> Bu konu onlara dayanıyor; kilit yok, istersen devam et.</p><ul class="list" style="margin-top:var(--s-2)">${miss.map(x => `<li>${link('konu', { id: x }, `<span class="grow"><span class="t">${esc(topicTitle(x))}</span></span>${icon('chev')}`)}</li>`).join('')}</ul></div>` : ''}
    ${t.legal ? `<div class="note warn" style="margin-top:var(--s-4)"><b>Mevzuat bilgisi.</b> ${t.legal.laws.length ? 'Dayanılan metinler: ' + esc(t.legal.laws.join('; ')) + '. ' : ''}${t.legal.checked ? `Bu metinler ${esc(t.legal.checked.date)} tarihinde resmî kaynaktan karşılaştırıldı. Mevzuat sonradan değişebilir; uygulamadan önce mevzuat.gov.tr'deki güncel hâline bak.` : `İçerik ${esc(t.legal.written)} tarihinde yazıldı. Mevzuat değişebilir; güncel metni resmî kaynaktan doğrula (mevzuat.gov.tr, MEB Özel Eğitim ve Rehberlik Hizmetleri Genel Müdürlüğü).`}</div>` : ''}
    ${t.course === 'braille' ? `<p style="margin-top:var(--s-4)">${link('braille', {}, `${icon('doc')} Braille hücre tablosu ve çevirici`, 'btn sm')}</p>` : ''}
    <div class="row" style="margin:var(--s-5) 0 var(--s-2)">${seg('Derinlik', depths, D)}<span class="spacer"></span>${speakButton()}<button class="btn sm" id="pdf">${icon('doc')} PDF</button></div>
    <p class="ess">${esc(t.essence)}</p>`;

  if (!full) {
    body += `<div id="ozet"><p>${esc(t.summary)}</p></div>
      <h2 class="sub">Anahtar kavramlar</h2><p>${t.concepts.map(esc).join(' · ')}</p>
      <h2 class="sub">Hızlı kartlar</h2><ul class="list">${t.cards.slice(0, 5).map(c => `<li><details style="padding:var(--s-3) 0"><summary style="cursor:pointer;font-weight:600">${esc(c.f)}</summary><p style="white-space:pre-line;margin-top:var(--s-2)">${esc(c.b)}</p></details></li>`).join('')}</ul>`;
  } else {
    const toc = [['isinma', 'Isınma'], ['anlatim', 'Anlatım'], ['sinif', 'Sınıftan örnek'], ['ornek', 'Örnek'], t.confused.length && ['karistirilan', 'Karıştırılanlar'], t.visual && ['gorsel', 'Görsel'], ['yarin', 'Yarın sınıfta'], ['anlat', 'Kendi cümlenle'], ['sinav', 'Mini sınav'], ['kartlar', 'Kartlar'], D === 'derinles' && ['derin', 'Derinleş'], ['kaynak', 'Kaynak']].filter(Boolean);
    body = body.replace('<p class="ess">', `<nav class="toc" aria-label="Konu bölümleri"><span class="lbl" aria-hidden="true">Bu sayfada:</span>${toc.map(([id, l]) => `<a href="#" data-jump="${id}">${l}</a>`).join('')}</nav><p class="ess">`);
    body += `<section class="sect" id="isinma"><h2>Isınma</h2><p class="small muted">Anlatımdan önce tek soru. Yanlış yapman sorun değil; merakını açmak için.</p><div class="panel" id="warm"></div></section>
      ${sec('anlatim', 'Anlatım', t.body.map(bodyHTML).join(''))}
      ${sec('sinif', 'Sınıftan örnek', `<div class="panel soft"><p style="margin:0">${esc(t.classroom)}</p></div>${t.classroomIsCase ? '<p class="small muted">Bu vaka mini sınavda da soruluyor.</p>' : ''}`)}
      ${sec('ornek', 'Örnek ve örnek olmayan', t.examples.map(pairHTML).join(''))}
      ${sec('karistirilan', 'Karıştırılanlar', t.confused.map(c => `<h3>${esc(c.a)} ile ${esc(c.b)}</h3><p>${esc(c.diff)}</p>`).join(''))}
      ${sec('gorsel', 'Görsel', visualHTML(t.visual))}
      ${sec('yarin', 'Yarın sınıfta', `<ol class="vsteps">${t.tomorrow.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`)}
      <section class="sect" id="anlat"><h2>Kendi cümlenle anlat</h2>
        <p class="small muted">Konuyu bir meslektaşına anlatır gibi iki üç cümleyle yaz. Sonra örnek açıklamayla karşılaştır ve kendine puan ver.</p>
        <label class="sr" for="ex">Açıklaman</label><textarea id="ex" rows="5">${esc(expl?.text || '')}</textarea>
        <div class="row" style="margin-top:var(--s-2)"><button class="btn" id="cmp">Örnek açıklamayla karşılaştır</button></div>
        <div id="cmpout"></div></section>
      <section class="sect" id="sinav"><h2>Mini sınav</h2><p class="small muted">${t.quiz.length} soru. Konunun bütün soruları için ${link('sinav', { mode: 'konu', topic: t.id }, 'konu sınavı', 'lnk')} var. Her soruda ne kadar emin olduğunu da seç; emin olup yanıldığın sorular önce yeniden öğretilir.</p><div class="panel" id="quiz"></div></section>`;
  }
  body += `<section class="sect" id="kartlar"><h2>Kartlar</h2><p class="small muted">Bu konunun ${t.cards.length} tekrar kartı. ${t.cards.some(c => ctx.cards[c.id]) ? 'Kartlar tekrar sisteminde; vadesi gelince Tekrar ekranında çıkar.' : 'Konuyu bitirdiğinde tekrar sistemine eklenir.'}</p>
    ${full ? `<ul class="list">${t.cards.map(c => `<li><details style="padding:var(--s-3) 0"><summary style="cursor:pointer;font-weight:600">${esc(c.f)}</summary><p style="white-space:pre-line;margin-top:var(--s-2)">${esc(c.b)}</p></details></li>`).join('')}</ul>` : ''}</section>`;
  if (D === 'derinles') {
    body += `<section class="sect" id="derin"><h2>Derinleş</h2>${rich(t.deep)}
      ${ev ? `<p><b>${ev[1]}.</b> ${esc(ev[2])}</p>` : ''}
      ${t.verify.length ? `<h3>Doğrulanması gerekenler</h3><ul>${t.verify.map(v => `<li>${esc(v)}</li>`).join('')}</ul>` : ''}</section>`;
  }
  body += `<section class="sect" id="kaynak"><h2>Kaynak</h2><ul>${t.sources.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
      ${t.verify.length && D !== 'derinles' ? `<p class="small"><b>Doğrulanacak bilgi.</b> Bu konuda resmî ya da birincil kaynaktan kontrol edilmesi gereken ${t.verify.length} ifade var. ${link('dogrulanacak', {}, 'Listeyi gör', 'lnk')}</p>` : ''}</section>
    <section class="sect"><button class="btn primary big" id="finish">${p.plan ? 'Konuyu bitir ve devam et' : st.status === 'done' ? 'Konuyu yeniden bitirdim' : 'Konuyu bitirdim'}</button>
      <p class="small muted" style="margin-top:var(--s-2)">Bitirince kartlar tekrar takvimine girer.</p></section>
    <section class="sect"><h2>Notun</h2><label class="sr" for="nt">Konu notu</label><textarea id="nt" rows="4" placeholder="Bu konuya dair kendi notun">${esc(note?.text || '')}</textarea>
      <p class="small muted">Öğrenciden söz edeceksen takma ad kullan; gerçek ad ve sağlık bilgisi yazma.</p>
      <div class="row"><button class="btn" id="mark">${icon('bookmark')} ${marked ? 'İşareti kaldır' : 'İşaretle'}</button></div>
      <p class="rep"><button class="lnk" data-report="${esc(t.id)}">Bu konuda hata var</button></p></section>
  </article>`;
  out.body = body;

  out.after = async m => {
    const lb = m.querySelector('#listen'); if (lb) mountPlayer(m, lb);
    const pb = m.querySelector('#pdf'); prepareSave();
    pb.onclick = async () => {
      const f = await sheet('<p>Telefonda açıp paylaş menüsünden yazdırabilir ya da saklayabilirsin.</p>', [{ label: 'Vazgeç', value: null }, { label: 'Kısa özet', value: 'ozet' }, { label: 'Tam anlatım', value: 'tam', primary: true }], { title: 'Konuyu PDF yap' });
      if (!f) return;
      pb.disabled = true; pb.lastChild.textContent = ' Hazırlanıyor…';
      try {
        const blob = await topicPDF(t, { course: course?.title || '', full: f === 'tam' });
        // Kaydetme penceresi dokunuş ister: dosya hazır olunca ayrı bir düğmeyle verilir
        if (!(await sheet(`<p>${esc(t.title)}, ${Math.max(1, Math.round(blob.size / 1024))} KB.</p>`, [{ label: 'Vazgeç', value: false }, { label: 'PDF dosyasını kaydet', value: true, primary: true }], { title: 'PDF hazır', onPick: v => { if (v) saveFile(fileName(t.title) + (f === 'tam' ? '' : '-ozet') + '.pdf', blob).then(r => toast(r === 'tamam' ? 'PDF kaydedildi.' : r === 'vazgecti' ? 'Kaydetmedin.' : 'Bu görünüm dosya kaydetmeye izin vermiyor. Bağlantıyı tarayıcıda açıp yeniden dene.', 5000)); } }))) return;
      } catch (e) { console.error(e); toast('PDF hazırlanamadı. İnternet bağlantını kontrol edip yeniden dene.', 5000); }
      finally { pb.disabled = false; pb.lastChild.textContent = ' PDF'; }
    };
    onSeg(m, 'Derinlik', async v => { p.depth = v; await setTopicState(t.id, { depth: v }); render(); });
    m.querySelectorAll('[data-jump]').forEach(a => a.onclick = e => { e.preventDefault(); m.querySelector('#' + a.dataset.jump)?.scrollIntoView({ behavior: smooth() }); });
    autosave(m.querySelector('#nt'), v => saveNote('not:' + t.id, v, { kind: 'konu', ref: t.id, title: t.title }));
    // İşaret yerinde değişir: sayfa başa dönmez, yarım kalan mini sınav silinmez
    m.querySelector('#mark').onclick = async e => {
      const b = e.currentTarget; marked = !marked;
      b.innerHTML = `${icon('bookmark')} ${marked ? 'İşareti kaldır' : 'İşaretle'}`;
      m.querySelector('#mk').textContent = marked ? ' · İşaretli' : '';
      await saveNote('isaret:' + t.id, marked ? 'işaretli' : '', { kind: 'isaret', ref: t.id, title: t.title });
    };
    let finishing = false;
    m.querySelector('#finish').onclick = async () => {
      if (finishing) return; finishing = true;
      const n = await introduceCards(t.id);
      await setTopicState(t.id, { status: 'done', doneAt: Date.now() });
      toast(n ? `${n} kart tekrar takvimine eklendi; ilk tekrar yarın.` : 'Konu bitti olarak işaretlendi.');
      if (p.plan) advance();
      else { m.querySelector('#finish').textContent = 'Bitti olarak işaretlendi'; finishing = false; }
    };
    if (!full) return;
    // ısınma
    const wq = await getQuestion(t.warmup);
    if (wq) mountQuestion(m.querySelector('#warm'), wq, { conf: false, topicLink: false, submitLabel: 'Cevabımı gör', onDone: () => { } });
    // kendi cümlenle
    const ex = m.querySelector('#ex');
    autosave(ex, v => saveNote('aciklama:' + t.id, v, { kind: 'aciklama', ref: t.id, title: t.title }));
    m.querySelector('#cmp').onclick = () => {
      const o = m.querySelector('#cmpout');
      o.innerHTML = `<div class="panel soft" style="margin-top:var(--s-3)"><p class="small muted">Örnek açıklama</p><p>${esc(t.essence)} ${esc(t.summary)}</p>
        <p class="small muted">Kontrol et: Anahtar kavramları (${t.concepts.map(esc).join(', ')}) doğru kullandın mı? Bir örnek verdin mi?</p>
        <div class="small muted" style="margin-bottom:var(--s-2)">Kendi açıklamanı nasıl buldun?</div>${seg('Öz puan', [[0, 'Eksik'], [1, 'Kısmen'], [2, 'Büyük ölçüde'], [3, 'Tam']], tstate(t.id).selfScore ?? '')}</div>`;
      onSeg(o, 'Öz puan', async v => { await setTopicState(t.id, { selfScore: +v }); toast('Öz değerlendirmen kaydedildi.'); });
    };
    // mini sınav
    // yeniden öğrenmede önce bu konuda emin olup yanıldığın sorular gelir
    const misQ = p.reteach ? ctx.misList.filter(id => id.startsWith('q-' + t.id.slice(1) + '-')) : [];
    const qs = (await Promise.all([...new Set([...misQ, ...t.quiz])].map(getQuestion))).filter(Boolean);
    const box = m.querySelector('#quiz');
    let i = 0, right = 0;
    const next = () => {
      if (i >= qs.length) {
        box.innerHTML = `<p><b>Mini sınav bitti: ${right} / ${qs.length} doğru.</b></p><p>${right === qs.length ? 'Konuyu bitirebilirsin.' : 'Yanlış yaptığın soruların açıklamalarına bir daha bak. Bu sorular yarın planında yeniden gelir; "Yalnız yanlışlarım" sınavında da bulursun.'}</p>`;
        return;
      }
      const q = qs[i];
      mountQuestion(box, q, {
        number: i + 1, total: qs.length, topicLink: false,
        onDone: async res => { if (res.correct) right++; await recordAttempt(q, res, res.conf, res.ms, 'konu'); },
        next: () => { i++; next(); box.scrollIntoView({ block: 'start', behavior: smooth() }); }, nextLabel: i + 1 < qs.length ? 'Sonraki soru' : 'Sonucu gör',
      });
    };
    next();
  };
});
