// Soru puanlama ve sınav seçimi. Saf fonksiyonlar.

/** Cevabı puanla. answer: seçim indeksi | eşleştirme dizisi | sıralama dizisi */
export function grade(q, answer) {
  switch (q.t) {
    case 'match': {
      const n = q.pairs.length;
      let ok = 0;
      for (let i = 0; i < n; i++) if (answer && answer[i] === q.pairs[i][1]) ok++;
      return { correct: ok === n, partial: ok / n };
    }
    case 'order': {
      const n = q.order.length;
      let ok = 0;
      for (let i = 0; i < n; i++) if (answer && answer[i] === q.order[i]) ok++;
      return { correct: ok === n, partial: ok / n };
    }
    default:
      return { correct: answer === q.a, partial: answer === q.a ? 1 : 0 };
  }
}

// Tohumlu rastgele (testlerde tekrarlanabilir)
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function shuffle(arr, rand = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Ağırlıklı sınav kur. parts: [{name,pct,pool:[q]}], n: soru sayısı.
 * Havuzu boş bölümün payı diğerlerine oranla dağıtılır; bu bölümler `missing` içinde döner.
 */
export function buildWeighted(parts, n, rand = Math.random) {
  const live = parts.filter(p => p.pool.length);
  const missing = parts.filter(p => !p.pool.length).map(p => p.name);
  const total = live.reduce((s, p) => s + p.pct, 0) || 1;
  const raw = live.map(p => ({ p, x: p.pct / total * n }));
  const alloc = raw.map(r => ({ p: r.p, k: Math.floor(r.x), f: r.x - Math.floor(r.x) }));
  let left = n - alloc.reduce((s, a) => s + a.k, 0);
  alloc.sort((a, b) => b.f - a.f);
  for (const a of alloc) { if (left <= 0) break; a.k++; left--; }
  const out = [];
  const plan = [];
  for (const a of alloc) {
    const take = Math.min(a.k, a.p.pool.length);
    out.push(...pickBalanced(a.p.pool, take, rand));
    plan.push({ name: a.p.name, n: take, want: a.k });
  }
  // Bir bölümün havuzu payından küçükse eksik, sorusu kalan bölümlerden tamamlanır: sınav kısa kalmaz.
  const used = new Set(out.map(q => q.id));
  for (const a of alloc) {
    if (out.length >= n) break;
    const extra = shuffle(a.p.pool.filter(q => !used.has(q.id)), rand).slice(0, n - out.length);
    for (const q of extra) { used.add(q.id); out.push(q); }
    plan.find(x => x.name === a.p.name).n += extra.length;
  }
  return { questions: shuffle(out, rand), plan, missing };
}

/** Uygulama düzeyini en az yarıya getiren seçim */
export function pickBalanced(pool, n, rand = Math.random) {
  const app = shuffle(pool.filter(q => q.bloom >= 3), rand);
  const low = shuffle(pool.filter(q => q.bloom < 3), rand);
  const out = [];
  const wantApp = Math.ceil(n / 2);
  out.push(...app.slice(0, wantApp));
  out.push(...low.slice(0, n - out.length));
  if (out.length < n) out.push(...app.slice(wantApp, wantApp + n - out.length));
  return out.slice(0, n);
}

/**
 * Sınav sonucu analizi. items: [{q, answer, correct, conf, ms, skip}]
 * skip: soru boş bırakıldı (ÖABT provası). Net = doğru − yanlış/4; boşlar netten düşmez.
 */
export function analyze(items, topicTitle = id => id) {
  const total = items.length;
  const right = items.filter(i => i.correct).length;
  const skipped = items.filter(i => i.skip).length;
  const wrong = items.filter(i => !i.correct && !i.skip).length;
  const byTopic = {};
  for (const it of items) {
    const t = it.q.topic;
    byTopic[t] = byTopic[t] || { topic: t, n: 0, ok: 0, mis: 0 };
    byTopic[t].n++; if (it.correct) byTopic[t].ok++;
    if (!it.correct && !it.skip && it.conf === 'sure') byTopic[t].mis++;
  }
  const topics = Object.values(byTopic).map(x => ({ ...x, rate: x.ok / x.n, title: topicTitle(x.topic) }))
    .sort((a, b) => a.rate - b.rate || b.mis - a.mis);
  const misconceptions = items.filter(i => !i.correct && !i.skip && i.conf === 'sure');
  const unsureRight = items.filter(i => i.correct && i.conf !== 'sure').length;
  const unsureWrong = items.filter(i => !i.correct && !i.skip && i.conf !== 'sure').length;
  const net = right - wrong / 4;
  const weak = topics.filter(t => t.rate < 0.7);
  const next = [];
  if (misconceptions.length) next.push({ kind: 'reteach', topic: misconceptions[0].q.topic, text: `"${topicTitle(misconceptions[0].q.topic)}" konusunda emin olduğun bir bilgi yanlış çıktı. Bu soru yarın planında yeniden sorulacak; önce konunun "Karıştırılanlar" bölümüne bak.` });
  for (const t of weak) { if (next.length >= 3) break; if (!next.some(x => x.topic === t.topic)) next.push({ kind: 'study', topic: t.topic, text: `"${t.title}" konusunda ${t.n} sorudan ${t.ok} doğru. Konuyu aç ve kartlarını tekrara ekle.` }); }
  if (next.length < 3 && unsureRight) next.push({ kind: 'review', text: `${unsureRight} soruyu emin olmadan doğru yaptın; bunlar yarın yeniden sorulacak.` });
  if (next.length < 3) next.push({ kind: 'mixed', text: 'Birkaç gün sonra karışık yoklama çöz; aralıklı sınanmak kalıcılığı artırır.' });
  return {
    total, right, wrong, skipped, pct: total ? Math.round(right / total * 100) : 0, net,
    // "Emin değilim" deyip yanlış yaptıklarını boş bıraksaydın net ne olurdu?
    netIfSkipUnsure: unsureWrong ? right - (wrong - unsureWrong) / 4 : null, unsureWrong, unsureRight,
    topics, misconceptions, next: next.slice(0, 3),
  };
}
