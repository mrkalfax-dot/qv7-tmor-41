// Çevrimdışı çalışma: uygulama kabuğu ve bütün içerik ilk açılışta önbelleğe alınır.
const VERSION = 'oeo-v15-2026-12-28';
const FILES = ["./", "./content/courses/aile.json", "./content/courses/arastirma.json", "./content/courses/ataturk-1.json", "./content/courses/ataturk-2.json", "./content/courses/beden.json", "./content/courses/bep.json", "./content/courses/bilisim.json", "./content/courses/braille.json", "./content/courses/butunlestirme.json", "./content/courses/cocuk-gelisimi.json", "./content/courses/degerlendirme.json", "./content/courses/dil-iletisim.json", "./content/courses/e-osb-dogal-ogretim-sureci-ve-uygulanmasi.json", "./content/courses/e-osb-yanlissiz-ogretim-yontemleri.json", "./content/courses/egitim-felsefesi.json", "./content/courses/egitim-psikolojisi.json", "./content/courses/egitim-sosyolojisi.json", "./content/courses/egitime-giris.json", "./content/courses/erken-cocukluk.json", "./content/courses/etik.json", "./content/courses/fen-sosyal.json", "./content/courses/gozlem.json", "./content/courses/isitme-gorme.json", "./content/courses/matematik.json", "./content/courses/materyal.json", "./content/courses/og-ozel-yetenek.json", "./content/courses/ogretim-ilke.json", "./content/courses/ogretim-teknolojileri.json", "./content/courses/okul-deneyimi.json", "./content/courses/okuma-yazma.json", "./content/courses/olcme.json", "./content/courses/ou-1.json", "./content/courses/ou-2.json", "./content/courses/oyun-muzik.json", "./content/courses/ozel-egitim.json", "./content/courses/politikalar.json", "./content/courses/rehberlik.json", "./content/courses/sanatsal.json", "./content/courses/sinif-yonetimi.json", "./content/courses/sosyal-uyum.json", "./content/courses/teknoloji.json", "./content/courses/tid.json", "./content/courses/topluma-hizmet.json", "./content/courses/turk-dili-1.json", "./content/courses/turk-dili-2.json", "./content/courses/turk-egitim-sistemi.json", "./content/courses/turk-egitim-tarihi.json", "./content/courses/turkce.json", "./content/courses/tymm.json", "./content/courses/uda.json", "./content/courses/yabanci-dil-1.json", "./content/courses/yabanci-dil-2.json", "./content/courses/zihin-osb.json", "./content/exams.json", "./content/field.json", "./content/index.json", "./css/app.css", "./css/tokens.css", "./fonts/manrope-400.ttf", "./fonts/manrope-700.ttf", "./icon-192.png", "./icon-512.png", "./icon.svg", "./index.html", "./js/app.js", "./js/ctx.js", "./js/data/backup.js", "./js/data/cloud.js", "./js/data/migrate.js", "./js/data/store.js", "./js/engine/fsrs.js", "./js/engine/mastery.js", "./js/engine/merge.js", "./js/engine/planner.js", "./js/engine/scoring.js", "./js/lib/pdf.js", "./js/lib/save.js", "./js/lib/tr.js", "./js/ui/core.js", "./js/ui/curriculum.js", "./js/ui/exam.js", "./js/ui/extra.js", "./js/ui/field.js", "./js/ui/progress.js", "./js/ui/question.js", "./js/ui/review.js", "./js/ui/search.js", "./js/ui/settings.js", "./js/ui/speak.js", "./js/ui/today.js", "./js/ui/topic.js", "./js/vendor/jspdf.js", "./manifest.webmanifest"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(e => { if (req.mode === 'navigate') return caches.match('./index.html'); throw e; })));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; })));
  }
});
