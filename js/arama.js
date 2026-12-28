// Arama: Türkçe ekleri soyar, günlük sözleri eş anlamlarıyla açar, yazım yanlışına dayanır, bütün metnin içine bakar. Dizin veri/arama.json, tools/dizin.mjs ile üretilir.
export const kat = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğışöüâîû]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ş: 's', ö: 'o', ü: 'u', â: 'a', î: 'i', û: 'u' }[c])).replace(/['’](\p{L}*)/gu, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
/* Ek soyma: harfler sadeleştiği için ünlü uyumu tek biçime iner. Aynı kural dizinde ve aramada çalışır; sonuç sözlük kökü olmak zorunda değil. */
const OZEL = { yiyor: 'ye', yedi: 'ye', yemek: 'yemek', yemegi: 'yemek', yemegini: 'yemek', yemekleri: 'yemek', yemekhane: 'yemekhane', yer: 'yer', yere: 'yer', yerde: 'yer', yerden: 'yer', yerinde: 'yerinde', su: 'su', suyu: 'su', bas: 'bas', basi: 'bas', basini: 'bas', basina: 'bas', basinda: 'bas', basiyla: 'bas', kafa: 'bas', agiz: 'agz', agzi: 'agz', burun: 'burn', karin: 'karn', alin: 'aln', alni: 'aln', alnini: 'aln', elini: 'el', eli: 'el', eline: 'el', elleri: 'el', ellerini: 'el', elden: 'el', elinden: 'el', eller: 'el', ali: 'ali', ayse: 'ayse', dis: 'dis', disi: 'dis', disleri: 'dis', dislerini: 'dis', ses: 'ses', sesi: 'ses', sesten: 'ses', sesinden: 'ses', sesler: 'ses', bez: 'bez', bezi: 'bez', bezden: 'bez', kaka: 'kaka', kakasi: 'kaka', kakasini: 'kaka', kakasiyla: 'kaka', cis: 'cis', cisini: 'cis', bep: 'bep', bepi: 'bep', bepe: 'bep', ram: 'ram', rama: 'ram', rami: 'ram', veli: 'veli', velisi: 'veli', veliye: 'veli', veliyle: 'veli', velinin: 'veli', veliler: 'veli', ilac: 'ilac', ilaci: 'ilac', ilacini: 'ilac', ilaclar: 'ilac', altina: 'altina', altini: 'altina', ustunu: 'ustunu', kendini: 'kendi', kendine: 'kendi', kendisine: 'kendi', kendisini: 'kendi', kendi: 'kendi', renk: 'renk', rengi: 'renk', renkleri: 'renk', renkler: 'renk', saat: 'saat', saati: 'saat', sinif: 'sinif', sinifa: 'sinif', sinifta: 'sinif', siniftan: 'sinif', sinifi: 'sinif', sinifin: 'sinif', arkadas: 'arkadas', anne: 'anne', annesi: 'anne', annesinden: 'anne', annesini: 'anne', baba: 'baba', babasi: 'baba', kardes: 'kardes', kardesi: 'kardes', kardesini: 'kardes', okul: 'okul', okula: 'okul', okulda: 'okul', okuldan: 'okul', okulu: 'okul', okulun: 'okul', sira: 'sira', siraya: 'sira', sirada: 'sira', sirasi: 'sira', sirasini: 'sira', sirasindan: 'sira', masa: 'masa', masaya: 'masa', masayi: 'masa', duvar: 'duvar', kapi: 'kapi', kapiya: 'kapi', kapisi: 'kapi', kapisindan: 'kapi', kapida: 'kapi', sayi: 'sayi', sayilar: 'sayi', sayilari: 'sayi', oyun: 'oyun', oyuncak: 'oyuncak', oyuncagi: 'oyuncak', oyuncagini: 'oyuncak', oyuncaklari: 'oyuncak', zil: 'zil', kagit: 'kagit', kagidi: 'kagit', kagidini: 'kagit', kagitlari: 'kagit', tuvalet: 'tuvalet', nobet: 'nobet', nobetleri: 'nobet', nobeti: 'nobet' };
const FIIL = '(?:u|i|a|e)?yor|di|du|ti|tu|mis|mus|acak|ecek|acag|eceg|mali|meli|makta|mekte';
const KISI = '(?:um|im|m|sun|sin|n|uz|iz|k|sunuz|siniz|lar|ler)?';
const reF = new RegExp(`^(.{2,}?)(m|ma|me|ama|eme|yama|yeme)?(${FIIL})(?:du|di|mus|mis|sa|se|ken|dir|dur)?${KISI}$`);
const EKLER = ['larindan', 'lerinden', 'larinda', 'lerinde', 'larini', 'lerini', 'larina', 'lerine', 'lariyla', 'leriyle', 'larin', 'lerin', 'lardan', 'lerden', 'larda', 'lerde', 'lari', 'leri', 'lara', 'lere', 'lar', 'ler', 'sindan', 'sinden', 'sinda', 'sinde', 'sundan', 'sunda', 'siyla', 'siyle', 'suyla', 'suyle', 'sini', 'sina', 'sine', 'sunu', 'suna', 'sune', 'nin', 'nun', 'imiz', 'umuz', 'iniz', 'unuz', 'indan', 'inden', 'undan', 'unden', 'inda', 'inde', 'unda', 'unde', 'iyla', 'iyle', 'uyla', 'uyle', 'ina', 'ine', 'ini', 'una', 'une', 'unu', 'dan', 'den', 'tan', 'ten', 'yla', 'yle', 'da', 'de', 'ta', 'te', 'la', 'le', 'ya', 'ye', 'yi', 'yu', 'si', 'su', 'im', 'um', 'in', 'un'];
const FEK = ['madan', 'meden', 'mayan', 'meyen', 'mayi', 'meyi', 'maya', 'meye', 'acagini', 'ecegini', 'acagina', 'ecegine', 'acagi', 'ecegi', 'masini', 'mesini', 'masina', 'mesine', 'masi', 'mesi', 'maktan', 'mekten', 'mak', 'mek', 'inca', 'ince', 'unca', 'unce', 'arak', 'erek', 'digini', 'dugunu', 'tigini', 'tugunu', 'digi', 'dugu', 'tigi', 'tugu', 'dugunda', 'diginda', 'diginde', 'ip', 'up', 'arsa', 'erse', 'irsa', 'irse', 'ursa', 'urse', 'maz', 'mez', 'ilir', 'ulur', 'ilir', 'an', 'en', 'ar', 'er', 'ir', 'ur', 'ma', 'me'];
const YUM = { b: 'p', d: 't', g: 'k' };
const bitir = s => { while (s.length >= 4 && /[aeiou]$/.test(s)) s = s.slice(0, -1); const y = YUM[s.at(-1)]; if (y) s = s.slice(0, -1) + y; return s.replace(/(.)\1$/, '$1'); };
const bellek = new Map();
/** Sözcük -> {k: kök, n: olumsuz mu} */
export function kok(w) {
  if (bellek.has(w)) return bellek.get(w); let r;
  if (/\d/.test(w)) r = { k: w, n: 0 };
  else if (/^ol(mek|ece|sem|se[my]|dur(ec|mek|me|se|uy|ur)|um(?!lu|suz)|up$)/.test(w)) r = { k: 'olum', n: 0 }; // ölmek sözleri olmak ile karışmasın
  else if (OZEL[w]) r = { k: OZEL[w], n: 0 };
  else {
    const m = reF.exec(w); let s = w, n = 0, f = 0;
    if (m && m[1].length >= 2) { s = m[1]; n = m[2] ? 1 : 0; f = 1; if (!n && /[^aeiou]m[iu]$/.test(m[1] + (m[3][0] || '')) && 0) n = 1; if (/[aeiou]m$/.test(s) && /^[iu]?yor/.test(m[3]) && s.length > 3) { s = s.slice(0, -1); n = 1; } else if (/[^aeiou]m$/.test(s) && /^[iu]yor/.test(m[3])) { s = s.slice(0, -1); n = 1; } }
    if (!f) for (let t = 0; t < 2; t++) { const e = FEK.find(x => s.endsWith(x) && s.length - x.length >= (x.length < 3 ? 4 : 3)); if (e) { if (/^ma(z|d|y)|^me(z|d|y)/.test(e)) n = 1; s = s.slice(0, -e.length); if (/^(ma|me)$/.test(e)) break; continue; } const g = EKLER.find(x => s.endsWith(x) && s.length - x.length >= (x.length < 3 ? 4 : 3)); if (!g) break; s = s.slice(0, -g.length); }
    if (s === 'y' || s === 'yi') s = 'ye'; if (s === 'di') s = 'de'; if (s === 'gid') s = 'git';
    r = { k: OZEL[s] || bitir(s), n };
  }
  bellek.set(w, r); return r;
}
/* Tek başına ayırt etmeyen sözler: hiç sayılmaz ya da az sayılır */
const BOS = new Set('ve bir bu su cok icin ne nasil ama ile de da mi mu ki diye gibi ben sen o hic her sey seyi seyler hep surekli duruyor ediyor eder etmek etti yapayim yapmaliyim yaparim yapabilirim ne zaman neden niye nicin olarak olan oluyor olur oldu olsun var daha en kadar sonra once zaman galiba sanirim bana beni benim onu ona onun lazim gerek gerekiyor istiyorum lutfen yardim hocam acaba durmadan ikide boyle soyle simdi artik bile sadece yalniz icinde disari yi yu ya ye nin nun hala sey seyi seyler kac kim kimler kimse olabilir olmali olabiliyor miyim muyum misin tekrar sirasinda ortasinda boyunca icinden arasinda uzerinde ustune ustunde altinda yaninda yanina yukari asagi disina gibi haftalardir gunlerdir aylardir cunku gore hiçbir hicbir tane falan kendi'.split(' ').filter(x => x !== 'kendi'));
const AZ = { ogrenc: .12, ogrenci: .12, cocuk: .12, cocu: .12, sinif: .3, ders: .3, okul: .4, ogretmen: .35, ogret: .5, kendi: .75, yap: .3, et: .1, ol: .1, dur: .15, iste: .45, ist: .45, ver: .35, al: .45, gel: .5, git: .5, cik: .5, soyl: .5, masa: .35, sira: .5, duvar: .35, bil: .4, el: .6, yer: .35, bas: .9, kop: .7, bul: .3, basl: .4, gun: .3, evd: .8, haft: .35, bahc: .5, gez: .5, ogl: .35, sabah: .6, sandaly: .5, teneffus: .5, kaybet: .9, bozuk: .6, dusuk: .5, anlam: .7, duzen: .5, cal: .8, ac: .5, atl: .7, kir: .8, iy: .3, kot: .5, buyuk: .5, kucuk: .5, yeni: .4, ozel: .4, egit: .4, egitim: .4, baska: .3, bask: .3, hatal: .7, hata: .7, gec: .5, koy: .3, calis: .5 };
/* Eş ve yakın anlamlılar. Aynı satırdakiler birbirini bulur. */
const ES = `vur carp yumruk tokat tokatl tekm yumrukl dov
fathead
bagir ciglik haykir
firlat at savur
yirt parcal
isir disl
tukur tukuruk salya
yol kopar cek
soyun ustunu ciplak
kac firar kayip kaybol uzaklas
agl aglam gozyas
ofk sinir kizgin kiz kriz cildir hirs
sall salla sallan don cirp stereotip
uy uyku uyu uyukl
islat altina cis
kaka diski bok
bez tuvalet
kus istifra
bayil baygin
nobet sara epilepsi haval kasil
kork kaygi endis
uzgun mutsuz uzul
sessiz sus icin
kavga saldir dovus itis
kufret kufr kufur argo
cal hirsiz asir
yalan
yut yutm
bogul bogaz tikan
mora morar moral morluk morart
siddet istismar taciz ihmal
intihar olum
yavas hecel hecele
okum oku
yaz yazi
toplam cikarm carpim carp bolm matematik islem
sayi rakam
harf ses
karistir cevir
renk sekil kavram
par alisveris
arkadas akran
paylas sira
oyn oyun
veli aile anne baba ebeveyn
kardes abi abla
kabul inkar
bep plan
amac hedef
form tablo cizelge
rapor tani
ram rehberlik
dilekc tutanak yazisma
kaynastir butunlestir kapsayici
yorul tuken tukenmis bitkin
konus iletisim
kekel takil
anlat ifad
motiv ilgisiz isteksiz
odul pekistirec
ipuc yardim
unut kalici
dikkat dagil odak
kipir hareketli hiperaktif yerinde
gurultu ses
kulak isit duy
gor goz kor
kir kirik
kan kana kanat
sis sislik
agri aci aciyor sizla
ilac hap surup
seker insulin diyabet
fircal firca yika
bagl
fotograf resim goruntu video
dalg alay zorba zorbalik
tablet telefon ekran
makarn ekmek yemek ye beslen
kum toprak silgi kagit boncuk tas
bakim temizlik ozbakim
giy giyin kiyafet ayakkabi elbis
sinav yazili test
evd ev
kesir matematik sayi ondalik
giy mont kazak tisort pantolon fermuar dugm corap esofman
ustunu tisort pantolon kazak
kasik catal
unut hatirl
mevcut kontenjan
imzal imz
panik panikl kork
sakl gizl
para cuzdan
instagram sosyal facebook whatsapp tiktok
horl uy
yanik yanig morluk yara iz
devamsiz devamsizl
yapistiric silgi
reddet hayir`.split('\n').map(l => l.split(' ').filter(Boolean).map(x => OZEL[x] || bitir(x)));
const esM = new Map(); for (const g of ES) for (const a of g) for (const b of g) if (a !== b) (esM.get(a) || esM.set(a, new Set()).get(a)).add(b);
export const sozler = s => kat(s).replace(/(^| )[a-z] (y[aeiu] )?(ile|ve) [a-z]( |$)/g, '$&harf ').split(' ').filter(w => w && (w.length > 1 || /\d/.test(w))).filter(w => !BOS.has(w)).map(h => ({ ...kok(h), h })).filter(x => x.k.length > 1);
const az = k => AZ[k] ?? 1;
/* Harf yanlışı: bir harf eksik, fazla, yanlış ya da yer değiştirmiş; uzun sözde iki */
export function uzak(a, b, en) {
  if (Math.abs(a.length - b.length) > en) return 9; let p = [], q = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const r = [i]; let m = i; for (let j = 1; j <= b.length; j++) { let c = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c = Math.min(c, p[j - 2] + 1); r[j] = c; if (c < m) m = c; } if (m > en) return 9; p = q; q = r; }
  return q[b.length];
}
/** d: dizin {v: kökler, df, U: [[tür, kimlik, başlık]], P: [[birim, çapa, başlık]], L: [birim, kök indisleri] kalıplar, p: kök başına [parça farkı, ağırlık…]} */
export function kur(d) {
  const N = d.P.length, vi = new Map(d.v.map((x, i) => [x, i])), idf = d.df.map(f => Math.log(1 + N / (f + 1)));
  const post = i => { const o = [], s = d.p[i]; let a = 0; for (let j = 0; j < s.length; j += 2) { a += s[j]; o.push([a, s[j + 1]]); } return o; };
  const kalip = d.L.map(([u, k, w, neg]) => ({ u, k, w, neg: new Set(neg || []) })), kIdx = new Map(); kalip.forEach((x, i) => x.k.forEach(t => (kIdx.get(t) || kIdx.set(t, []).get(t)).push(i)));
  const W = i => idf[i] * az(d.v[i]);
  /* Bir arama sözünün dizindeki karşılıkları: kendisi, eş anlamı, önek, yazım yanlışı */
  const yuz = new Map(); (d.y || []).forEach(h => { const k = h[0]; (yuz.get(k) || yuz.set(k, []).get(k)).push(h); }); const yuzS = new Set(d.y);
  /* Yazım yanlışı önce sözün kendi yazılışında aranır: kafsını, msaya, vuruyr */
  const duzelt = x => {
    const f = d.df[vi.get(x.k)] || 0; if (x.h.length < 4 || yuzS.has(x.h) || f > 9 || /\d/.test(x.h)) return []; const en = x.h.length > 7 ? 2 : 1; let iyi = 9, l = [];
    for (const h of yuz.get(x.h[0]) || []) { const u = uzak(x.h, h, en); if (u > en) continue; if (u < iyi) { iyi = u; l = []; } if (u === iyi) l.push(h); } return l.slice(0, 6).map(h => kok(h).k);
  };
  const karsilik = x => {
    const m = new Map(), ek = (k, w) => { const i = vi.get(k); if (i != null && !(m.get(i) >= w)) m.set(i, w); };
    ek(x.k, 1); for (const s of esM.get(x.k) || []) ek(s, .62);
    for (const k of duzelt(x)) { ek(k, .85); for (const s of esM.get(k) || []) ek(s, .55); }
    if (x.k.length >= 4) d.v.forEach((v, i) => { if (m.has(i)) return; if (v.length > x.k.length && v.startsWith(x.k) && v.length - x.k.length <= 3) m.set(i, .7); else if (v.length >= 4 && x.k.startsWith(v) && x.k.length - v.length <= 2) m.set(i, .6); });
    if (!vi.has(x.k) || d.df[vi.get(x.k)] < 2) if (x.k.length >= 4) { const en = x.k.length > 7 ? 2 : 1; d.v.forEach((v, i) => { if (!m.has(i) && v[0] === x.k[0] && uzak(x.k, v, en) <= en) m.set(i, .55); }); }
    return m;
  };
  const ara = (s, tur) => {
    const q = sozler(s), gor = new Set(), T = []; for (const x of q) { if (gor.has(x.k)) continue; gor.add(x.k); const m = karsilik(x); const w = vi.has(x.k) ? W(vi.get(x.k)) : m.size ? Math.max(...[...m].map(([i, k]) => W(i) * k)) : Math.log(1 + N) * az(x.k); T.push({ ...x, m, w }); }
    const top = T.reduce((n, t) => n + t.w, 0); if (!top) return { l: [], q };
    const B = new Map(), al = u => B.get(u) || B.set(u, { u, f: 0, b: 0, par: null, kap: 0 }).get(u);
    /* 1. Kalıplar: öğretmenin söyleyeceği sözlerle benzerlik */
    const aday = new Set(); for (const t of T) for (const [i] of t.m) for (const k of kIdx.get(i) || []) aday.add(k);
    for (const ki of aday) {
      const K = kalip[ki]; let es = 0, kt = 0; const kw = K.k.reduce((n, i) => n + W(i), 0);
      for (const t of T) { let e = 0, ii = -1; for (const i of K.k) { const w = t.m.get(i); if (w > e) { e = w; ii = i; } } if (e) { if (t.n !== (K.neg.has(ii) ? 1 : 0) && d.v[ii] !== 'kendi') e *= .72; es += t.w * e; kt += W(ii) * e; } }
      const c1 = es / top, c2 = kt / (kw || 1), f = (c1 * .68 + c2 * .32) * K.w * (c1 > .3 ? 1 : .6), o = al(K.u); if (f > o.f) o.f = f; if (c1 > o.kap) o.kap = c1;
    }
    /* 2. Metnin içi: en iyi parça */
    const S = new Map(); for (const t of T) { const pr = new Map(); for (const [i, w] of t.m) for (const [p, g] of post(i)) { const v = w * (g / (g + 1.6)); if (!(pr.get(p) >= v)) pr.set(p, v); } for (const [p, v] of pr) { const o = S.get(p) || S.set(p, [0, 0]).get(p); o[0] += t.w * v; o[1] += t.w * Math.min(1, v * 2.2); } }
    for (const [p, [s1, k1]] of S) { const [u] = d.P[p], v = s1 / top * (.35 + .65 * k1 / top), o = al(u); if (v > o.b) { o.b = v; o.par = p; } if (k1 / top * .8 > o.kap) o.kap = k1 / top * .8; }
    const TW = { o: 1.08, s1: 1, k: .97, y: .86, v: .8, l: .84, a: .8 };
    let l = [...B.values()].map(o => { const t = d.U[o.u]; return { t: t[0], id: t[1], b: t[2], par: o.par == null ? null : d.P[o.par], kap: o.kap, f: o.f, g: o.b, p: (o.f + .62 * o.b) * (TW[t[0]] || .8) }; });
    if (tur) l = l.filter(x => x.t === tur); l.sort((a, b) => b.p - a.p);
    return { l, q: T, iyi: !!l[0] && l[0].kap > .42 && l[0].p > .46 };
  };
  ara.kokler = q => new Set(q.flatMap(t => t.m ? [...t.m].map(([i]) => d.v[i]) : [t.k]));
  return ara;
}
