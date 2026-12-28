// Dosya kaydetme: uygulama bağlantısında onay penceresiyle, kendi adresinde tarayıcının indirmesiyle.
let dl = null;
/** Bu görünümde dosya kaydedilebiliyor mu (önceden sorulur, böylece dokunuş anında beklenmez) */
export function prepareSave() {
  if (dl) return dl;
  dl = window.claude?.use ? Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 8000))]).catch(() => null) : Promise.resolve('tarayici');
  return dl;
}
/** Döner: 'tamam' | 'vazgecti' | 'yok' */
export async function saveFile(filename, blob) {
  const d = await prepareSave();
  if (!d) return 'yok';
  if (d === 'tarayici') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return 'tamam';
  }
  try { await d.save({ filename, data: blob }); return 'tamam'; }
  catch (e) { console.error(e); return e?.code === 'declined' ? 'vazgecti' : 'yok'; }
}
