// Tekrar ekranı: aralıklı tekrar (FSRS) kart çalışması, karışık sıra, klavye kısayolları.
import { register, esc, icon, link, setLeaveGuard, state } from './core.js';
import { ctx, dueCards, todaysCards, getCard, gradeCard, topicTitle, forgettingSoon, opts } from '../ctx.js';
import { preview, fmtInterval } from '../engine/fsrs.js';
import { nextStepButton, wirePlanNext, planProg } from './today.js';
import { plural } from '../lib/tr.js';

/** Farklı derslerin kartlarını dönüşümlü sıralar (aynı dersten kartlar art arda gelmesin). */
function interleave(cards) {
  const by = {};
  for (const c of cards) { const k = ctx.topicMeta[ctx.cardIndex[c.id]]?.c || 'x'; (by[k] = by[k] || []).push(c); }
  const lists = Object.values(by); const out = [];
  while (lists.some(l => l.length)) for (const l of lists) if (l.length) out.push(l.shift());
  return out;
}

register('tekrar', async (out) => {
  out.title = 'Tekrar';
  const due = dueCards();
  const { today, later } = todaysCards();
  const capped = due.length > 0 && !today.length; // bugünlük sınır doldu
  const total = Object.keys(ctx.cards).length;
  const soon = forgettingSoon(Date.now(), 6);
  out.body = `<section class="hero"><h1>${today.length ? `${plural(today.length, 'kart')} seni bekliyor.` : capped ? 'Bugünkü tekrar sınırına ulaştın.' : total ? 'Şu an vadesi gelen kart yok.' : 'Tekrar kartların konu bitirdikçe gelir.'}</h1>
    <p class="lead">${today.length ? 'Farklı derslerin kartları sırayla, karışık gelir.' : capped ? `Bekleyen ${plural(due.length, 'kart')} sonraki günlere kaldı. İstersen bugün de sürdürebilirsin.` : total ? 'Kartlar unutmak üzere olduğun gün geri döner. Yeni bir konu açabilirsin.' : 'Bir konuyu bitirdiğinde kartları buraya eklenir.'}</p>
    ${today.length ? `<button class="btn primary big" data-go="tekrar-oturum">${icon('play')} Tekrara başla</button>` : capped ? link('tekrar-oturum', { extra: true }, 'Yine de devam et', 'btn') : `<button class="btn primary" data-tab="mufredat">Müfredata git</button>`}
    ${later && today.length ? `<p class="small muted" style="margin-top:var(--s-3)">${plural(later, 'kart')} günlük sınırı aştığı için sonraki günlere dağıtıldı. Sınırı Ayarlar'dan değiştirebilirsin.</p>` : ''}</section>
    ${total ? `<section class="sect"><h2 class="sr">Özet</h2><div class="stats"><div class="stat"><b>${total}</b><span>takvimdeki kart</span></div><div class="stat"><b>${Object.values(ctx.cards).filter(c => c.state === 'review' && c.s >= 21).length}</b><span>kalıcı hâle gelen kart</span></div><div class="stat"><b>${ctx.settings.reviewCap}</b><span>günlük tekrar sınırı</span></div></div></section>` : ''}
    ${soon.length ? `<section class="sect"><h2>Unutulmak üzere olanlar</h2><ul class="list">${soon.map(({ c, r }) => `<li><div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(topicTitle(ctx.cardIndex[c.id]))}</span><span class="s">Hatırlama olasılığı yaklaşık %${Math.round(r * 100)} · ${fmtInterval(c, Date.now()).replace(/^(?!bugün).*/, '$& sonra')} soruluyor</span></span></div></li>`).join('')}</ul></section>` : ''}
    <section class="sect"><p class="small muted">Nasıl çalışır: Kartı gör, cevabı kafanda söyle, sonra aç ve dürüstçe notla. Unuttum dediğin kart, araya birkaç kart girdikten sonra aynı oturumda yeniden gelir; Kolay ise uzun bir süre göstermez. Her kart, unutmaya en yakın olduğun gün geri gelir.</p></section>`;
});

/** Kart arkasındaki açıklama: kısa cevap başta tekrarlanıyorsa çıkarılır. */
function why(c) {
  let b = String(c.b || '').trim(); const a = String(c.a || '').trim();
  if (a && b.startsWith(a)) b = b.slice(a.length).replace(/^[\s.:;,—-]+/, '');
  return b;
}

const GR = [[1, 'Unuttum', 'again'], [2, 'Zor', ''], [3, 'İyi', 'good'], [4, 'Kolay', '']];

register('tekrar-oturum', async (out, p) => {
  out.title = 'Tekrar';
  out.prog = planProg(p);
  let ids = p.ids;
  if (!ids) ids = todaysCards(p.extra).today.map(c => c.id);
  const queue = interleave(ids.map(id => ctx.cards[id]).filter(Boolean));
  if (!queue.length) {
    out.body = state('check', 'Şu an tekrar edilecek kart yok', 'Yeni bir konu bitirdiğinde kartları burada çıkar.', p.plan ? '' : '<button class="btn primary" data-tab="mufredat">Müfredata git</button>') + (p.plan ? nextStepButton() : '');
    out.after = wirePlanNext; return;
  }
  let i = 0, shown = false, done = 0, again = 0, busy = false;
  out.body = `<div class="read"><div class="row small muted"><span id="cnt"></span><span class="spacer"></span><span class="kbdhint">Kısayol: boşluk aç, 1-4 notla</span></div><div style="margin:var(--s-2) 0 var(--s-4)" id="pb"></div><div class="panel" id="card"></div><div id="foot" class="sticky"></div></div>`;
  out.after = m => {
    const card = m.querySelector('#card');
    async function draw() {
      if (i >= queue.length) {
        document.removeEventListener('keydown', key);
        card.innerHTML = `<div class="state">${icon('check')}<h3>Oturum bitti</h3><p>${plural(done, 'kart')} çalıştın${again ? `; ${again} kartı unuttun, onlar kısa süre sonra yeniden gelecek` : ''}.</p></div>`;
        m.querySelector('#foot').classList.remove('sticky');
        m.querySelector('#foot').innerHTML = p.plan ? nextStepButton() : `<div class="row" style="margin-top:var(--s-4)"><button class="btn primary" data-tab="bugun">Bugün ekranına dön</button></div>`;
        wirePlanNext(m); m.querySelector('#cnt').textContent = ''; m.querySelector('#pb').innerHTML = '';
        return;
      }
      const st = queue[i];
      const c = await getCard(st.id);
      if (!m.isConnected) return;
      m.querySelector('#cnt').textContent = `${i + 1} / ${queue.length}`;
      m.querySelector('#pb').innerHTML = `<div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>`;
      if (!c) { i++; return draw(); }
      const tid = ctx.cardIndex[st.id];
      const pv = preview(st, Date.now(), opts());
      card.innerHTML = `<div class="flash"><div class="small muted" style="margin-bottom:var(--s-3)">${esc(topicTitle(tid))}</div><div class="f">${esc(c.f)}</div>${shown ? (c.a ? `<div class="b"><div class="ans">${esc(c.a)}</div>${why(c) ? `<div class="why">${esc(why(c))}</div>` : ''}</div>` : `<div class="b">${esc(c.b)}</div>`) : ''}</div>`;
      m.querySelector('#foot').innerHTML = shown
        ? `<div class="grades" style="margin-top:var(--s-4)" role="group" aria-label="Ne kadar iyi hatırladın?">${GR.map(([g, l, cls]) => `<button class="btn ${cls}" data-g="${g}"><span>${l}</span><small>${fmtInterval(pv[g], Date.now())}</small></button>`).join('')}</div>`
        : `<button class="btn primary big" style="margin-top:var(--s-4)" id="show">Cevabı göster</button>`;
      const sb = m.querySelector('#show'); if (sb) { sb.onclick = () => { shown = true; draw(); }; sb.focus(); }
      m.querySelectorAll('[data-g]').forEach(b => b.onclick = () => rate(+b.dataset.g));
      if (shown) m.querySelector('[data-g="3"]').focus();
    }
    async function rate(g) {
      if (busy || !shown || i >= queue.length) return; // çift dokunuş ya da basılı kalan tuş ikinci kez notlamasın
      busy = true;
      const id = queue[i].id;
      const nc = await gradeCard(id, g);
      done++;
      if (g === 1) { again++; queue.splice(Math.min(queue.length, i + 4), 0, nc); } // en az 3 kart sonra
      i++; shown = false;
      try { await draw(); } finally { busy = false; }
    }
    const key = e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      // Odak başka bir düğmedeyse (ör. Kapat) boşluk ve Enter o düğmeyi çalıştırır
      if (e.target.closest?.('input,textarea,select,a,button:not(#show)') && !/^[1-4]$/.test(e.key)) return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); shown = true; draw(); }
      else if (shown && /^[1-4]$/.test(e.key)) { e.preventDefault(); rate(+e.key); }
    };
    document.addEventListener('keydown', key);
    setLeaveGuard(() => { document.removeEventListener('keydown', key); return true; });
    draw();
  };
});
