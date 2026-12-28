// Ayarlar: süre ve sınırlar, okuma ve görünüm, hatırlatma, yedekleme, sınav ağırlıkları.
import { register, esc, icon, seg, onSeg, render, toast, sheet, confirmBox, link, tab } from './core.js';
import { ctx, saveSettings, loadState } from '../ctx.js';
import { exportAll, validate, importAll } from '../data/backup.js';
import { migrate } from '../data/migrate.js';
import { applySettings } from '../app.js';
import { cloud, syncNow, duringImport } from '../data/cloud.js';
import { saveFile, prepareSave } from '../lib/save.js';
import { fmtDate, plural } from '../lib/tr.js';

/** Hesaptaki kaydın durumu, sade cümleyle */
function cloudText() {
  const ago = () => { const m = Math.round((Date.now() - cloud.at) / 60000); return m < 1 ? 'az önce' : m < 60 ? `${m} dakika önce` : `saat ${new Date(cloud.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`; };
  switch (cloud.phase) {
    case 'yok': return 'İlerlemen yalnız bu cihazda tutulur. Buradaki kayıtlar Claude içindeki uygulamayla kendiliğinden eşitlenmez; birinden öbürüne yedekle taşıyabilirsin.';
    case 'bekle': return 'Hesabınla birleştiriliyor. Bu sürerken çalışabilirsin.';
    case 'tamam': return `İlerlemen bu cihazda ve kendi Claude hesabında. Son eşitleme: ${ago()}. Aynı bağlantıyı başka cihazda açınca kaldığın yerden sürer.`;
    case 'diger': return 'Uygulama başka bir sekmede de açık; hesaba kaydetmeyi o sekme yapıyor.';
    case 'dolu': return cloud.note;
    default: return 'Şu an hesabına ulaşılamıyor. Çalışmaların bu cihazda kayıtlı; bağlantı gelince hesabına da gönderilir.';
  }
}
register('ayarlar', async (out, p) => {
  out.title = 'Ayarlar';
  const s = ctx.settings;
  const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
  out.body = `<div class="read">
  <section class="sect" style="margin-top:0"><h2>Çalışma</h2>
    <p class="f">Günlük süre</p>${seg('Süre', [[5, '5 dk'], [15, '15 dk'], [30, '30 dk'], [60, '60 dk']], s.minutes)}
    <div class="row" style="margin-top:var(--s-4)"><div style="flex:1"><label class="f" for="np">Günlük yeni kart sınırı</label><input type="number" id="np" min="0" max="100" value="${s.newPerDay}" inputmode="numeric"></div>
    <div style="flex:1"><label class="f" for="rc">Günlük tekrar sınırı</label><input type="number" id="rc" min="10" max="999" value="${s.reviewCap}" inputmode="numeric"></div></div>
    <p class="small muted">Sınırı aşan tekrarlar silinmez, sonraki günlere dağıtılır.</p>
    <p class="f" style="margin-top:var(--s-3)">Hatırlama hedefi</p>${seg('Hedef', [[0.85, '%85'], [0.9, '%90 (önerilen)'], [0.95, '%95']], s.retention)}
    <p class="small muted" style="margin-top:var(--s-2)">Hedef yükseldikçe kartlar daha sık gelir.</p>
  </section>
  <section class="sect"><h2>Görünüm ve okuma</h2>
    <p class="f">Tema</p>${seg('Tema', [['system', 'Cihaza uy'], ['light', 'Açık'], ['dark', 'Koyu']], s.theme)}
    <p class="f" style="margin-top:var(--s-4)">Yazı tipi</p>${seg('Yazı', [['sans', 'Manrope'], ['atkinson', 'Atkinson'], ['lexend', 'Lexend']], s.font)}
    <p class="f" style="margin-top:var(--s-4)">Yazı boyutu</p>${seg('Boyut', [[1, '%100'], [1.15, '%115'], [1.3, '%130'], [1.5, '%150'], [2, '%200']], s.fontScale).replace('class="seg"', 'class="seg wrap"')}
    <p class="f" style="margin-top:var(--s-4)">Satır aralığı</p>${seg('Satır', [['normal', 'Normal'], ['genis', 'Geniş']], s.lineHeight)}
    <label class="check" style="margin-top:var(--s-3)"><input type="checkbox" id="ls" ${s.letterSpacing ? 'checked' : ''}><span>Harf aralığını aç</span></label>
    <label class="check"><input type="checkbox" id="hc" ${s.contrast === 'yuksek' ? 'checked' : ''}><span>Yüksek karşıtlık</span></label>
    <label class="check"><input type="checkbox" id="rm" ${s.reduceMotion ? 'checked' : ''}><span>Hareketi azalt</span></label>
  </section>
  <section class="sect"><h2>Hatırlatma</h2>
    <label class="check"><input type="checkbox" id="rem" ${s.remind ? 'checked' : ''}><span>O gün çalışmadıysam belirlediğim saatten sonra hatırlat</span></label>
    <label class="f" for="rt">Saat</label><input type="time" id="rt" value="${esc(s.remindAt)}" style="max-width:160px">
    <p class="small muted">Hatırlatma, uygulama açıkken Bugün ekranında görünür. Uygulama kapalıyken telefon bildirimi gelmez; bunun için telefonunun kendi hatırlatıcısını kur.</p>
  </section>
  <section class="sect" id="yedek"><h2>Kayıtların</h2>
    <p id="cl" role="status">${esc(cloudText())}</p>
    <div class="row" style="margin-bottom:var(--s-4)"><button class="btn" id="sync" ${cloud.phase === 'yok' ? 'hidden' : ''}>Şimdi eşitle</button></div>
    <h3>Yedek</h3><p>${s.lastBackupAt ? `Son yedek: ${fmtDate(s.lastBackupAt)}.` : 'Henüz yedek almadın.'} ${cloud.phase === 'yok' ? `Uygulama ${s.backupEveryDays} günde bir yedek almanı hatırlatır.` : 'Hesabındaki kayda ek olarak arada bir yedek almak iyi olur.'}</p>
    <div class="row"><button class="btn primary" id="exp">${icon('doc')} Yedeği kopyala</button><button class="btn" id="dl">Dosya olarak kaydet</button></div>
    <p class="small muted">${inFrame ? 'Kopyalanan metni Notlar ya da e-posta taslağı gibi güvenli bir yere yapıştır. ' : ''}Geri yüklemek için yedek dosyasını seç ya da metni aşağıya yapıştır.</p>
    <div class="row" style="margin-top:var(--s-3)"><label class="btn" for="imf">${icon('doc')} Yedek dosyası seç</label><input type="file" id="imf" class="sr" accept="application/json,.json,.txt"><span class="small muted" id="imfn">Dosya seçilmedi</span></div>
    <label class="f" for="imt" style="margin-top:var(--s-3)">Ya da yedek metni</label><textarea id="imt" rows="3" placeholder="Yedek metnini buraya yapıştır"></textarea>
    <button class="btn" id="imp" style="margin-top:var(--s-2)">Yedeği önizle ve geri yükle</button>
  </section>
  <section class="sect"><h2>Sınav ve başlangıç</h2>
    <label class="f" for="exd">ÖABT sınav tarihin</label><input type="date" id="exd" value="${esc(s.examDate || '')}">
    <p class="small muted" style="margin:var(--s-1) 0 var(--s-4)">Girersen kart aralıkları sınav gününü aşmaz ve Bugün ekranında kalan konulara göre tempo görürsün. Boş bırakabilirsin.</p>
    <ul class="list">
    <li>${link('oabt-agirlik', {}, `<span class="grow"><span class="t">ÖABT provası konu dağılımı</span><span class="s">${s.oabtWeights ? 'Sen değiştirdin' : 'Varsayılan dağılım'}</span></span>${icon('chev')}`)}</li>
    <li>${link('seviye', {}, `<span class="grow"><span class="t">Seviye belirlemeyi yeniden yap</span><span class="s">Her dersten en çok iki soru; bölerek yapabilirsin</span></span>${icon('chev')}`)}</li>
    <li>${link('ders-yonet', {}, `<span class="grow"><span class="t">Dersleri düzenle</span><span class="s">Gizle, dönemini değiştir, kendi dersini ekle</span></span>${icon('chev')}`)}</li>
    <li>${link('telefon', {}, `<span class="grow"><span class="t">Telefon denemesi</span><span class="s">15 dakikalık işaretlemeli liste</span></span>${icon('chev')}`)}</li>
    <li>${link('hatalar', {}, `<span class="grow"><span class="t">Bildirdiğin hatalar</span><span class="s">Gör, kopyala, Claude'a ilet</span></span>${icon('chev')}`)}</li>
  </ul></section>
  <section class="sect"><h2>Hakkında</h2><p class="small">İçerik: ${plural(ctx.index.stats.topics, 'konu')}, ${plural(ctx.index.stats.questions, 'soru')}, ${plural(ctx.index.stats.cards, 'kart')}; derleme ${esc(ctx.index.built)}. ${ctx.store.kind === 'idb' ? 'Kayıtlar bu cihazda tutulur' + (cloud.phase === 'yok' ? '.' : '; hesabına da eşitlenir.') : 'Bu tarayıcı kalıcı kayda izin vermiyor; sayfayı kapatınca ilerleme silinir. Yedek almayı unutma.'} Müfredat omurgası YÖK 2018 Özel Eğitim Öğretmenliği Lisans Programı.</p></section>
  </div>`;
  out.after = m => {
    const save = async (patch, msg) => { await saveSettings(patch); applySettings(); if (msg) toast(msg); };
    onSeg(m, 'Süre', v => save({ minutes: +v }));
    onSeg(m, 'Hedef', v => save({ retention: +v }, 'Yeni aralıklar bundan sonraki tekrarlarda geçerli.'));
    onSeg(m, 'Tema', v => save({ theme: v }));
    onSeg(m, 'Yazı', v => save({ font: v }));
    onSeg(m, 'Boyut', v => save({ fontScale: +v }));
    onSeg(m, 'Satır', v => save({ lineHeight: v }));
    m.querySelector('#exd').onchange = e => save({ examDate: e.target.value || null }, e.target.value ? 'Sınav tarihin kaydedildi.' : 'Sınav tarihi kaldırıldı.');
    // Sınır dışı ya da boş değer düzeltilir ve alanda gerçekten kaydedilen sayı görünür
    const num = (id, key, min, max, def) => { m.querySelector(id).onchange = async e => {
      const raw = e.target.value.trim(), v = raw === '' || !Number.isFinite(+raw) ? def : Math.max(min, Math.min(max, Math.round(+raw)));
      e.target.value = v; await save({ [key]: v }, String(v) === raw ? '' : `En az ${min}, en çok ${max} olabilir; ${v} kaydedildi.`);
    }; };
    num('#np', 'newPerDay', 0, 100, 15); num('#rc', 'reviewCap', 10, 999, 150);
    m.querySelector('#ls').onchange = e => save({ letterSpacing: e.target.checked });
    m.querySelector('#hc').onchange = e => save({ contrast: e.target.checked ? 'yuksek' : 'normal' });
    m.querySelector('#rm').onchange = e => save({ reduceMotion: e.target.checked });
    m.querySelector('#rem').onchange = e => save({ remind: e.target.checked });
    m.querySelector('#rt').onchange = e => save({ remindAt: e.target.value || '20:00' });
    // yedek
    const dump = async () => JSON.stringify(await exportAll(ctx.store));
    m.querySelector('#exp').onclick = async () => {
      const done = n => save({ lastBackupAt: Date.now() }, `Yedek kopyalandı (${Math.round(n / 1024)} KB). Güvenli bir yere yapıştır.`);
      const job = dump();
      // iPhone, kopyalamaya yalnız dokunuşun içinde başlanırsa izin verir; bu yüzden metin hazırlanırken istek açılır.
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': job.then(t => new Blob([t], { type: 'text/plain' })) })]); await done((await job).length); return; } catch { /* aşağıdaki yolu dene */ }
      }
      const txt = await job;
      try { await navigator.clipboard.writeText(txt); await done(txt.length); return; } catch { /* pano kapalı: metin gösterilir */ }
      const shown = sheet(`<p class="small">Pano kullanılamadı. Metnin tamamını seçip kopyala, sonra "Kopyaladım" de.</p><textarea id="bk" rows="8" readonly style="font-size:12px">${esc(txt)}</textarea>`, [{ label: 'Vazgeç', value: false }, { label: 'Kopyaladım', value: true, primary: true }], { title: 'Yedek metni' });
      const ta = document.querySelector('#bk'); if (ta) { ta.focus(); ta.select(); }
      if (await shown) await save({ lastBackupAt: Date.now() }, 'Yedek tarihi kaydedildi.');
    };
    prepareSave();
    const cl = m.querySelector('#cl'), sy = m.querySelector('#sync');
    const showCl = () => { if (!m.isConnected) { document.removeEventListener('oeo-hesap', showCl); return; } cl.textContent = cloudText(); };
    document.addEventListener('oeo-hesap', showCl);
    sy.onclick = async () => { sy.disabled = true; sy.textContent = 'Eşitleniyor…'; const ok = await syncNow().catch(() => false); sy.disabled = false; sy.textContent = 'Şimdi eşitle'; showCl(); toast(ok ? 'Kayıtların hesabınla aynı.' : 'Şu an eşitlenemedi. Çalışmaların bu cihazda duruyor.'); };
    const dl = m.querySelector('#dl');
    if (dl) dl.onclick = async () => {
      const r = await saveFile(`yedek-${new Date().toLocaleDateString('sv')}.json`, new Blob([await dump()], { type: 'application/json' }));
      if (r === 'tamam') await save({ lastBackupAt: Date.now() }, 'Yedek dosyası kaydedildi.');
      else toast(r === 'vazgecti' ? 'Yedek kaydedilmedi.' : 'Bu görünüm dosya kaydetmeye izin vermiyor. "Yedeği kopyala" düğmesini kullan.', 5000);
    };
    m.querySelector('#imp').onclick = async () => {
      let txt = m.querySelector('#imt').value.trim();
      const f = m.querySelector('#imf').files[0];
      if (!txt && f) txt = await f.text();
      if (!txt) { toast('Önce yedek dosyasını seç ya da metni yapıştır.'); return; }
      let obj; try { obj = JSON.parse(txt.replace(/^\uFEFF/, '')); } catch { await sheet('<h3>Yedek okunamadı</h3><p>Metin geçerli bir yedek değil. Kopyalarken eksik kalmış olabilir; yedeği yeniden kopyalayıp dene.</p>'); return; }
      const v = validate(obj);
      if (!v.ok) { await sheet(`<h3>Bu yedek yüklenemez</h3><ul>${v.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`); return; }
      const choice = await sheet(`<h3>Yedek önizlemesi</h3><p>${v.exportedAt ? 'Tarih: ' + esc(fmtDate(Date.parse(v.exportedAt))) : ''}</p>
        <ul><li>${v.counts.cards} kart durumu</li><li>${v.counts.attempts} soru denemesi</li><li>${v.counts.logs} tekrar kaydı</li><li>${v.counts.topics} konu durumu</li><li>${v.counts.notes} not</li></ul>${v.skipped ? `<p class="small">${v.skipped} bozuk kayıt atlanacak.</p>` : ''}
        <p><b>Değiştir</b>: bu cihazdaki ilerlemenin yerine yedeği koyar. <b>Birleştir</b>: mevcut ilerlemeyi korur, yedekte olup burada olmayanları ekler.</p>`,
        [{ label: 'Vazgeç', value: null }, { label: 'Birleştir', value: 'merge' }, { label: 'Değiştir', value: 'replace', primary: true }]);
      if (!choice) return;
      if (choice === 'replace' && !(await confirmBox(`${cloud.phase === 'yok' ? 'Bu cihazdaki' : 'Bu cihazdaki ve hesabındaki'} ilerlemenin yerine yedekteki gelecek. Önce mevcut durumu yedeklemek istersen Vazgeç de.`, 'Değiştir', 'Vazgeç', { title: 'İlerleme değiştirilsin mi?' }))) return;
      try {
        await duringImport(async () => { await importAll(ctx.store.raw, obj, choice); await migrate(ctx.store, null); await loadState(); applySettings(); }, choice === 'replace');
      } catch (e) { console.error(e); await sheet('<p>Yedek yüklenirken bir hata oldu. Bu cihazdaki ilerlemen değişmedi. Depolama dolmuş olabilir; yer açıp yeniden dene.</p>', undefined, { title: 'Yedek yüklenemedi' }); return; }
      ctx.onWrite?.('kv', null);
      await tab('bugun');
      toast(choice === 'merge' ? 'Yedek birleştirildi.' : 'Yedek geri yüklendi.');
    };
    m.querySelector('#imf').onchange = e => { const f = e.target.files[0]; m.querySelector('#imfn').textContent = f ? f.name : 'Dosya seçilmedi'; };
    if (p.focus) m.querySelector('#' + p.focus)?.scrollIntoView();
  };
});

// ÖABT provası konu dağılımı: ayarların ortasında 21 sayı alanı durmasın diye ayrı ekranda.
register('oabt-agirlik', async (out) => {
  out.title = 'ÖABT konu dağılımı';
  const r = await fetch('content/exams.json'); if (!r.ok) throw new Error('exams.json yüklenemedi');
  const ex = await r.json();
  const W = ctx.settings.oabtWeights || {};
  out.body = `<div class="read"><h1>ÖABT provası konu dağılımı</h1><p class="small muted">${esc(ex.oabt.note)} Her bölümün yüzde payını yaz; toplam 100 olmalı.</p>
    <table class="vtable"><tbody>${ex.oabt.parts.map((pt, i) => `<tr><td><label for="w${i}">${esc(pt.name)}</label></td><td style="width:96px"><input type="number" id="w${i}" data-w="${esc(pt.name)}" min="0" max="100" step="0.5" inputmode="decimal" value="${W[pt.name] ?? pt.pct}"></td></tr>`).join('')}</tbody></table>
    <div class="row" style="margin-top:var(--s-3)"><span class="small" id="wsum" aria-live="polite"></span><span class="spacer"></span><button class="btn" id="wreset">Varsayılana dön</button><button class="btn primary" id="wsave">Kaydet</button></div></div>`;
  out.after = m => {
    const save = async (patch, msg) => { await saveSettings(patch); applySettings(); if (msg) toast(msg); };
    const ws = [...m.querySelectorAll('[data-w]')];
    const sum = () => { const t = Math.round(ws.reduce((a, i) => a + (+i.value || 0), 0) * 100) / 100; m.querySelector('#wsum').textContent = `Toplam: ${t.toLocaleString('tr-TR')}`; return t; };
    ws.forEach(i => i.oninput = sum); sum();
    m.querySelector('#wsave').onclick = async () => { const t = sum(); if (ws.some(i => +i.value < 0)) { toast('Bir bölümün payı eksi olamaz.'); return; } if (Math.abs(t - 100) > 0.01) { toast(`Toplam ${t.toLocaleString('tr-TR')}; 100 olmalı.`); return; } await save({ oabtWeights: Object.fromEntries(ws.map(i => [i.dataset.w, +i.value])) }, 'Dağılım kaydedildi.'); };
    m.querySelector('#wreset').onclick = async () => { await save({ oabtWeights: null }, 'Varsayılan dağılıma dönüldü.'); render(); };
  };
});
