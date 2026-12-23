/* Screens and input. All game maths lives in engine.js. */
(function () {
  'use strict';
  const E = Engine, KEY = 'enterprise-calc';
  const $ = id => document.getElementById(id);
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const usd = n => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US') + (n ? 'k' : '');
  const signed = n => (n > 0 ? '+' : '') + usd(n);
  const low = r => E.RES_NAME[r].toLowerCase();
  const costText = c => ['cash', 'wood', 'steel', 'oil', 'coal'].filter(k => c[k]).map(k => k === 'cash' ? usd(c.cash) : `${c[k]} ${low(k)}`).join(' + ') || 'free';

  const ICON = {
    wood: '<circle cx="7" cy="16" r="4"/><circle cx="17" cy="16" r="4"/><circle cx="12" cy="8" r="4"/>',
    coal: '<path fill="currentColor" d="M4 14l4-8 8-1 5 7-3 7H8z"/>',
    iron: '<path d="M4 14l4-8 8-1 5 7-3 7H8zM8 6l4 6 9 0M12 12l-4 7"/>',
    steel: '<path d="M5 4h14v4h-5v8h5v4H5v-4h5V8H5z"/>',
    crude: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
    oil: '<path d="M6 4h12v16H6zM6 9.500h12M6 14.500h12"/>',
    rail: '<path d="M8 3L5 21M16 3l3 18M7.500 7h9M6.700 12h10.600M6 17h12"/>',
    undo: '<path d="M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

  // ---- State -------------------------------------------------------------
  let S = null, undo = [], lastTurn = null, tab = 'turn', sheet = null, toastTimer, setupOhio = false;
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.S && d.S.v === 1) { S = E.normalize(d.S); undo = d.undo || []; lastTurn = d.lastTurn || null; }
    } catch (e) { /* unreadable save: start fresh */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ S, undo, lastTurn })); }
    catch (e) { toast('This browser is not saving your game. Keep this page open.'); }
  }
  function change(fn) {
    const before = E.clone(S);
    const next = fn(S);
    if (next) S = next;
    E.normalize(S);
    undo.push(before); if (undo.length > 60) undo.shift();
    save(); render();
  }
  function toast(text, action) {
    clearTimeout(toastTimer);
    $('toast').innerHTML = `<span>${text}</span>${action || ''}`;
    toastTimer = setTimeout(() => { $('toast').innerHTML = ''; }, action ? 8000 : 4000);
  }

  // ---- Shared pieces -----------------------------------------------------
  const btn = (a, label, cls = '', off = false) => `<button type="button" class="btn ${cls}" data-a="${a}" ${off ? 'disabled' : ''}>${label}</button>`;
  function step(a, value, min, max, label) {
    const n = parseInt(value, 10);
    return `<div class="step"><button type="button" data-a="${a}:-1" aria-label="Less ${label}" ${n <= min ? 'disabled' : ''}>−</button><output>${value}</output><button type="button" data-a="${a}:1" aria-label="More ${label}" ${n >= max ? 'disabled' : ''}>+</button></div>`;
  }
  const toggle = (a, on, label) => `<button type="button" class="switch" role="switch" aria-checked="${!!on}" aria-label="${label}" data-a="${a}"><i></i></button>`;
  const row = (title, sub, right) => `<div class="row"><div><strong>${title}</strong>${sub ? `<small>${sub}</small>` : ''}</div>${right || ''}</div>`;
  const led = (label, n, total) => `<div class="led ${total ? 't' : ''}"><span>${label}</span><span class="${n > 0 ? 'gain' : n < 0 ? 'loss' : ''}">${total === 'cash' ? usd(n) : signed(n)}</span></div>`;
  const dots = n => `<span class="lv" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</span>`;
  const notes = (f, steps) => f.blocks.filter(b => steps.includes(b.step)).map(b => `<p class="note bad">${b.text}.</p>`).join('') + f.warnings.filter(b => steps.includes(b.step)).map(b => `<p class="note">${b.text}.</p>`).join('');
  const tags = g => [g.canada && 'Canada', g.power && 'your states'].filter(Boolean).join(', ');
  const gname = g => `Level ${g.level}${tags(g) ? ` (${tags(g)})` : ''}`;
  const section = (title, side, body) => `<section><header><h2>${title}</h2><span>${side || ''}</span></header>${body}</section>`;

  function holdings(f) {
    return `<div class="stock" aria-label="Your resources">${E.RES.map(r => {
      const a = S.res[r], b = f.res[r];
      return `<button type="button" data-a="open:res:${r}" aria-label="${E.RES_NAME[r]}: ${a} now, ${b} after this turn. Edit"><span class="n">${icon(r)}${E.RES_NAME[r]}</span><b>${a}</b><span class="to ${b > a ? 'up' : b < a ? 'down' : ''}">${b === a ? '' : `→ ${b}`}</span></button>`;
    }).join('')}</div>`;
  }

  // ---- Turn --------------------------------------------------------------
  function viewTurn(f) {
    const p = S.plan;
    const income = [];
    if (f.dividends) income.push(row('Dividends', '', `<span class="amt gain">${signed(f.dividends)}</span>`));
    if (f.payout) income.push(row('Bank payout', `${usd(f.deposits)} deposited last turn`, `<span class="amt gain">${signed(f.payout)}</span>`));
    const bought = E.SELLABLE.filter(r => p.buy[r]).map(r => `${p.buy[r]} ${low(r)}`).join(', ');
    const start = `<div class="card">${income.join('')}
      <div class="row"><div><strong>Free resource</strong></div><div class="pair" role="group" aria-label="Free resource">${['wood', 'coal'].map(r => `<button type="button" class="btn ${p.bonus === r ? 'on' : ''}" aria-pressed="${p.bonus === r}" data-a="bonus:${r}">1 ${low(r)}</button>`).join('')}</div></div>
      ${row('Buy resources', bought ? `${bought} for ${usd(f.buyCost)}` : 'Market price + $1k each', btn('open:buy', bought ? 'Change' : 'Buy'))}</div>`;

    const prod = S.groups.map((g, i) => {
      const T = E.TYPES[g.type], out = g.run * E.outputOf(S, g.type, g.level, g), c = { cash: g.run * E.runCash(S, g.type, g), coal: g.run * (T.run.coal || 0) };
      const sub = g.run ? `${T.uses ? `Up to ${out}` : `+${out}`} ${low(T.makes)}, costs ${costText(c)}` : 'Not running';
      return row(`${g.count === 1 ? T.name : T.plural} ${dots(g.level)}`, `${tags(g) ? cap(tags(g)) + '. ' : ''}${sub}`, step(`run:${i}`, `${g.run}<small>/${g.count}</small>`, 0, g.count, `${T.plural} level ${g.level} running`));
    }).join('');
    const lines = S.lines.map((l, i) => {
      const c = E.lineCost(S, l.tracks);
      return row(`Railroad line ${i + 1}`, `${l.tracks} track${l.tracks > 1 ? 's' : ''}, ${l.use ? `costs ${costText(c)}` : 'not used'}`, toggle(`line:${i}`, l.use, `Use railroad line ${i + 1}`));
    }).join('');

    const builds = p.builds.map((b, i) => row(buildName(b), costText(E.itemCost(S, b)), btn(`unplan:${i}`, 'Remove', 'plain'))).join('');
    const rolls = f.rollTotal ? row('Rolls to build outside cities', '', `<span class="amt loss">${signed(-f.rollTotal)}</span>`) : '';

    const sell = E.SELLABLE.map(r => {
      const have = Math.max(0, f.afterBuild.res[r]), isAll = S.sell[r] === 'all';
      return `<div class="row"><div><strong>${E.RES_NAME[r]}</strong><small>${usd(E.sellPrice(S, r))} each${f.soldValue[r] ? `, <span class="gain">${signed(f.soldValue[r])}</span>` : ''}</small></div>
        <button type="button" class="btn ${isAll ? 'on' : ''}" aria-pressed="${isAll}" aria-label="Always sell all ${low(r)}" data-a="sellall:${r}">All</button>${step(`sell:${r}`, `${f.sold[r]}<small>/${have}</small>`, 0, have, `${low(r)} to sell`)}</div>`;
    }).join('');
    const extra = (E.active(S, 'interstate') ? row('Interstate shipments', '$1k tax each', step('ship', p.shipments, 0, 99, 'shipments')) : '') +
      (S.power ? row('Units sold in your states', 'Political Power pays $1k more each', step('psales', Math.min(p.powerSales, f.units), 0, f.units, 'units sold in your states')) : '');

    const slots = E.bankSlots(S), traded = E.COMPANIES.filter(k => p.trades[k]);
    const inv = (slots.length ? row('Bank deposits', `Pays out next turn`, `<span class="amt">${usd(f.invest)}</span>`) : '') + (traded.length ? row('Shares', traded.map(k => `${p.trades[k] > 0 ? 'Buy' : 'Sell'} ${Math.abs(p.trades[k])} ${k}`).join(', '), `<span class="amt">${signed(f.tradeNet)}</span>`) : '');

    return holdings(f) +
      section('Start of turn', '', notes(f, ['start']) + start) +
      section('Production', f.runCost + f.railCost || f.coalUse + f.railCoal ? costText({ cash: f.runCost + f.railCost, coal: f.coalUse + f.railCoal }) : '', notes(f, ['produce']) + `<div class="card">${prod + lines || '<p class="empty">No buildings yet. Add them on the Buildings tab.</p>'}</div>`) +
      section('Build and upgrade', costText(f.buildTotal) === 'free' ? '' : costText(f.buildTotal), notes(f, ['build']) + `<div class="card">${builds + rolls}${row(builds ? 'Add more' : 'Nothing planned', '', btn('tab:build', 'Choose'))}</div>`) +
      section('Sell', f.sales ? signed(f.sales) : '', notes(f, ['sell']) + `<div class="card">${sell}${extra}${row('Sell prices', 'Update when the market moves', btn('open:prices', 'Change'))}</div>`) +
      section('Invest', '', notes(f, ['invest']) + `<div class="card">${inv}${row('Banks and shares', '', btn('tab:money', 'Open'))}</div>`);
  }
  function buildName(b) {
    if (b.kind === 'upgrade') return `${E.TYPES[b.type].name} to level ${b.level + 1}`;
    if (b.kind === 'build') return `New ${E.TYPES[b.type].name.toLowerCase()}`;
    if (b.kind === 'track') return b.line === 'new' ? 'Track on a new line' : `Track on line ${b.line + 1}`;
    if (b.kind === 'bank') return 'New bank';
    return `Bank ${b.i + 1} to level ${S.banks[b.i].level + 1}`;
  }

  // ---- Buildings ---------------------------------------------------------
  /** What's missing to add this cost on top of the plan, or ''. */
  function missing(f, c) {
    const out = [], a = f.afterBuild;
    if (c.cash > a.cash) out.push(usd(c.cash - Math.max(0, a.cash)));
    ['wood', 'steel', 'oil'].forEach(r => { if ((c[r] || 0) > a.res[r]) out.push(`${c[r] - Math.max(0, a.res[r])} ${low(r)}`); });
    return out.join(' and ');
  }
  function buyButton(f, a, label, c, off) {
    const m = missing(f, c);
    return `<button type="button" class="btn upg ${m ? 'cant' : ''}" data-a="${a}" ${off || m ? 'disabled style="opacity:1"' : ''}><span>${label}<small>${m ? `Short ${m}` : 'Tap to add to this turn'}</small></span><span>${costText(c)}</span></button>`;
  }
  function viewBuild(f) {
    const p = S.plan;
    const owned = E.TYPE_KEYS.filter(t => S.groups.some(g => g.type === t) || p.builds.some(b => b.kind === 'build' && b.type === t));
    const rest = E.TYPE_KEYS.filter(t => !owned.includes(t));
    const cards = owned.map(t => {
      const T = E.TYPES[t], n = p.builds.filter(b => b.kind === 'build' && b.type === t).length;
      const groups = S.groups.map((g, i) => {
        if (g.type !== t) return '';
        const up = E.upgradeCost(S, t, g.level), planned = p.builds.filter(b => b.kind === 'upgrade' && E.sameGroup(b, g)).length;
        const gain = up ? E.outputOf(S, t, g.level + 1, g) - E.outputOf(S, t, g.level, g) : 0;
        return `<div class="group"><div class="head"><div><strong>${g.count} × ${dots(g.level)}${gname(g)}</strong></div>${btn(`open:group:${i}`, 'Edit', 'plain')}</div>
          <div class="facts"><div>${E.outputOf(S, t, g.level, g)} ${low(T.makes)}<small>makes each</small></div><div>${costText({ cash: E.runCash(S, t, g), coal: T.run.coal })}<small>to run each</small></div><div>${T.store[g.level - 1]}<small>storage each</small></div></div>
          ${up ? buyButton(f, `upgrade:${i}`, `Upgrade one: +${gain} ${low(T.makes)} a turn`, up, planned >= g.count) : '<p class="sub">Top level</p>'}
          ${planned ? `<div class="planned"><span>${planned} upgrade${planned > 1 ? 's' : ''} planned</span>${btn(`unupgrade:${i}`, 'Undo one', 'plain')}</div>` : ''}</div>`;
      }).join('');
      return `<div class="card"><div class="type">${icon(T.makes)}<h3>${T.plural}</h3>${btn(`open:new:${t}`, 'Build')}</div>${groups}${n ? `<div class="group planned" style="margin:0"><span>${n} new planned</span>${btn(`unbuild:${t}`, 'Undo one', 'plain')}</div>` : ''}</div>`;
    }).join('');
    const others = rest.length ? `<div class="card">${rest.map(t => row(E.TYPES[t].name, costText(E.buildCost(S, t)), btn(`open:new:${t}`, 'Build'))).join('')}</div>` : '';

    const count = E.trackCount(S), pt = p.builds.filter(b => b.kind === 'track'), full = count + pt.length >= E.trackCap(S);
    const tc = E.buildCost(S, 'track'), poor = missing(f, tc);
    const trackRow = (name, sub, ref) => {
      const n = pt.filter(b => String(b.line) === String(ref)).length;
      return `<div class="row"><div><strong>${name}</strong><small>${sub}${n ? `<span class="gain">${sub ? ', ' : ''}${n} planned</span>` : ''}</small></div>${n ? btn(`untrack:${ref}`, 'Undo', 'plain') : ''}${ref !== 'new' ? btn(`open:line:${ref}`, 'Edit', 'plain') : ''}${btn(`track:${ref}`, '+ Track', '', full || !!poor)}</div>`;
    };
    const rail = section('Railroads', `${count + pt.length} of ${E.trackCap(S)} tracks`, `${full ? '<p class="note">You have built all your track.</p>' : poor ? `<p class="note">Short ${poor} for more track.</p>` : ''}<div class="card">${S.lines.map((l, i) => trackRow(`Line ${i + 1}: ${l.tracks} track${l.tracks > 1 ? 's' : ''}`, `${costText(E.lineCost(S, l.tracks))} to run`, i)).join('')}${trackRow('New line', `${costText(tc)} per track`, 'new')}
      ${row('Already have a line?', 'Enter it without paying', btn('open:line:add', 'Enter'))}</div>`);
    return holdings(f) + (notes(f, ['build']) ? `<section>${notes(f, ['build'])}</section>` : '') + section('Buildings', '', cards + others) + rail;
  }

  // ---- Banks and shares --------------------------------------------------
  function viewMoney(f) {
    const p = S.plan;
    const banks = E.bankSlots(S).map(b => {
      const real = !b.planned, i = +b.ref.slice(1), src = real ? S.banks[i] : null, max = E.BANK.max[b.level - 1];
      const up = real && b.level === src.level ? E.upgradeCost(S, 'bank', src.level) : null;
      return `<div class="group"><div class="head"><div><strong>${real ? `Bank ${i + 1}` : 'New bank'}</strong> ${dots(b.level)}<span class="sub">${real && src.deposit ? `Pays ${usd(E.bankPayout(S, src))} this turn` : 'Nothing to collect this turn'}</span></div>${real ? btn(`open:bank:${i}`, 'Edit', 'plain') : btn(`unplan:${i}`, 'Remove', 'plain')}</div>
        <div class="row" style="padding:8px 0"><div><strong>Deposit</strong><small>Limit ${usd(max)}, returns ${usd(Math.ceil(b.invest * E.bankPercent(S, b.level) / 100))}</small></div>${btn(`investmax:${b.ref}`, 'Max', b.invest === max ? 'on' : '')}<div class="step"><button type="button" data-a="invest:${b.ref}:-1" aria-label="Deposit less" ${b.invest <= 0 ? 'disabled' : ''}>−</button><output>${usd(b.invest)}</output><button type="button" data-a="invest:${b.ref}:1" aria-label="Deposit more" ${b.invest >= max ? 'disabled' : ''}>+</button></div></div>
        ${up ? buyButton(f, `bankup:${i}`, `Upgrade: limit ${usd(E.BANK.max[src.level])}`, up) : real && b.level > src.level ? `<div class="planned"><span>Upgrade planned</span>${btn(`unbankup:${i}`, 'Undo', 'plain')}</div>` : ''}</div>`;
    }).join('');
    const shares = E.COMPANIES.map(k => {
      const st = S.stocks[k], t = p.trades[k], cash = E.tradeCash(S, st.step, t);
      return `<div class="group"><div class="head"><div><strong>${k}</strong><span class="sub">You own ${st.shares}, paying ${usd(st.shares * E.DIVIDEND[st.step])} a turn</span></div>${btn(`open:stock:${k}`, 'Edit', 'plain')}</div>
        <div class="row" style="padding:8px 0"><div><strong>Price ${usd(E.SHARE_PRICE[st.step])}</strong><small>Dividend ${usd(E.DIVIDEND[st.step])}</small></div>${step(`price:${k}`, st.step + 1, 1, E.maxStep(S) + 1, `price step for ${k}`)}</div>
        <div class="row" style="padding:8px 0 0"><div><strong>${t > 0 ? `Buy ${t}` : t < 0 ? `Sell ${-t}` : 'Buy or sell'}</strong><small class="${cash < 0 ? 'loss' : cash > 0 ? 'gain' : ''}">${t ? signed(cash) : 'This turn'}</small></div>${step(`trade:${k}`, t, -st.shares, E.maxShares(S) - st.shares, `${k} shares`)}</div></div>`;
    }).join('');
    const note = notes(f, ['invest', 'build']);
    return (note ? `<section>${note}</section>` : '') +
      section('Banks', `Return ${[...new Set([1, 2, 3].map(l => E.bankPercent(S, l) / 100))].join(' / ')}x next turn`, `<div class="card">${banks}<div class="group">${buyButton(f, 'buybank', 'Build a bank', E.buildCost(S, 'bank'))}</div></div>`) +
      section('Shares', `Up to ${E.maxShares(S)} per company`, `<div class="card">${shares}</div>`);
  }

  // ---- Events ------------------------------------------------------------
  const pickName = p => p === 'rail' ? 'railroads' : E.TYPES[p] ? E.TYPES[p].plural.toLowerCase() : p;
  function viewEvents() {
    const act = S.events.map((e, i) => {
      const d = E.EVENTS[e.id];
      return `<div class="group"><div class="head"><div><strong>${d.name}${e.pick ? `: ${pickName(e.pick)}` : ''}</strong><span class="sub">${d.text}</span></div></div>
        <div class="row" style="padding:8px 0 0"><div>Rounds left</div>${btn(`endevent:${i}`, 'End', 'plain')}${step(`rounds:${i}`, e.rounds, 1, 9, 'rounds left')}</div></div>`;
    }).join('');
    const mono = E.SELLABLE.map(r => row(E.RES_NAME[r], `Sells for ${usd(E.MONOPOLY[r])} more`, toggle(`mono:${r}`, S.monopoly[r], `${E.RES_NAME[r]} monopoly`))).join('');
    return section('Active events', '', `<div class="card">${act || '<p class="empty">Nothing in play. Costs and prices are normal.</p>'}<div class="group">${btn('open:events', 'Play an event card', 'go wide')}</div></div>`) +
      section('Political Power', '', `<div class="card">${row('I own every building in a state color', 'Strikes do not affect you, except the national strike. Mark buildings in those states with Edit on the Buildings tab.', toggle('power', S.power, 'Political Power'))}</div>`) +
      section('Monopolies', 'Own 80%, at least 5', `<div class="card">${mono}</div>`);
  }

  // ---- Sheets ------------------------------------------------------------
  const field = (a, value, label) => `<div class="num">${btn(`${a}:-1`, '−')}<input type="number" inputmode="numeric" aria-label="${label}" data-c="${a}" value="${value}">${btn(`${a}:1`, '+')}</div>`;
  const quick = (a, ns, f = n => (n > 0 ? '+' : '−') + Math.abs(n)) => `<div class="chips">${ns.map(n => btn(`${a}:${n}`, f(n))).join('')}</div>`;
  const SHEETS = {
    cash: () => ['Cash on hand', `<p>In thousands. Use this for deals, tariffs and corrections.</p>${field('cash', S.cash, 'Cash in thousands')}${quick('cash', [-10, -5, 5, 10])}`],
    res: r => [E.RES_NAME[r], `<p>Correct what you hold now, for trades or lost goods.</p>${field(`res:${r}`, S.res[r], E.RES_NAME[r])}${quick(`res:${r}`, [-5, -3, 3, 5])}`],
    buy: () => ['Buy resources', `<p>You must be connected to the city. Each major city sells 5 steel and 5 refined oil. Each minor city sells 3 wood and 3 coal.</p><div class="card">${E.SELLABLE.map(r => row(E.RES_NAME[r], `${usd(E.buyPrice(S, r))} each`, step(`buy:${r}`, S.plan.buy[r], 0, 99, low(r)))).join('')}</div>`],
    prices: () => ['Sell prices', `<p>Set the market price on the board. Your bonuses are added for you.${E.active(S, 'war') ? ' War is on: set each to the top of its track.' : ''}</p><div class="card">${E.SELLABLE.map(r => { const m = E.priceSet(S)[r], y = E.sellPrice(S, r); return row(E.RES_NAME[r], y > m ? `You get ${usd(y)}` : '', `<div class="step"><button type="button" data-a="market:${r}:-1" aria-label="Lower ${low(r)} price" ${m <= 0 ? 'disabled' : ''}>−</button><output>${usd(m)}</output><button type="button" data-a="market:${r}:1" aria-label="Raise ${low(r)} price">+</button></div>`); }).join('')}</div>`],
    new: (t, f) => {
      const T = E.TYPES[t], n = S.plan.builds.filter(b => b.kind === 'build' && b.type === t).length;
      const pure = E.active(S, 'pureFood');
      return [`Build: ${T.name.toLowerCase()}`, `<div class="card">${T.out.map((o, i) => `<div class="led"><span>${dots(i + 1)}Level ${i + 1}</span><span>makes ${o}, stores ${T.store[i]}</span></div>`).join('')}<div class="led"><span>Running cost</span><span>${costText({ cash: E.runCash(S, t), coal: T.run.coal })}</span></div>${T.uses ? `<div class="led"><span>Uses</span><span>1 ${low(T.uses)} per ${low(T.makes)}</span></div>` : ''}</div>
        ${buyButton(f, `build:${t}`, 'Build one', E.buildCost(S, t))}
        ${n ? `<div class="planned"><span>${n} planned this turn</span>${btn(`unbuild:${t}`, 'Undo one', 'plain')}</div>` : ''}
        ${T.roll ? `<div class="card">${row('Rolls outside a city', `${usd(E.rollCost(S, t))} each, succeeds on ${pure ? '1' : T.roll === 1 ? '1-3' : '1-2'}`, step(`roll:${t}`, S.plan.rolls[t], 0, 99, 'rolls'))}</div>` : ''}
        <div class="card">${row('Already own one?', 'Add it without paying', btn(`addfree:${t}`, 'Add free'))}</div>`];
    },
    group: i => {
      const g = S.groups[i]; if (!g) return null;
      const T = E.TYPES[g.type];
      return [`${T.plural}, level ${g.level}`, `<p>These corrections are free.</p><div class="card">${row('How many you own', cap(tags(g)) || '', step(`gcount:${i}`, g.count, 0, 99, T.plural.toLowerCase()))}</div>
        <div class="card">${row('In Canada', 'Federal acts do not apply', btn(`move:${i}:canada`, g.canada ? 'Move one out' : 'Move one in'))}${row('In a state color you own', 'Costs $1k less with Political Power', btn(`move:${i}:power`, g.power ? 'Move one out' : 'Move one in'))}
        ${g.level < 3 ? row('Raise one level', '', btn(`move:${i}:up`, 'Raise one')) : ''}${g.level > 1 ? row('Lower one level', '', btn(`move:${i}:down`, 'Lower one')) : ''}</div>`];
    },
    line: i => i === 'add'
      ? ['Enter a railroad line', `<p>A line is track that no city interrupts. How many tracks does it have?</p><div class="chips">${[1, 2, 3, 4, 5, 6].map(n => btn(`addline:${n}`, n, '', E.trackCount(S) + n > E.trackCap(S))).join('')}</div><p class="sub">You can lengthen it afterwards with Edit.</p>`]
      : S.lines[i] ? [`Railroad line ${+i + 1}`, `<p>These corrections are free. Use them for starting track, bandits and storms.</p><div class="card">${row('Tracks', `${costText(E.lineCost(S, S.lines[i].tracks))} to run`, step(`ltrack:${i}`, S.lines[i].tracks, 0, S.lines[i].tracks + E.trackCap(S) - E.trackCount(S), 'tracks'))}${S.lines[i].tracks > 1 ? row('Split the line', 'Move one track to a new line', btn(`split:${i}`, 'Split one')) : ''}</div>`] : null,
    bank: i => S.banks[i] ? [`Bank ${+i + 1}`, `<div class="card">${row('Deposit inside', 'Money waiting to pay out', '')}</div>${field(`deposit:${i}`, S.banks[i].deposit, 'Deposit in thousands')}<div class="chips">${btn(`halve:${i}`, 'Halve deposit')}${btn(`dropbank:${i}`, 'Remove bank')}</div>`] : null,
    stock: k => [`${k} shares`, `<p>Free correction, for shares from event cards or deals.</p><div class="card">${row('You own', '', step(`shares:${k}`, S.stocks[k].shares, 0, E.maxShares(S), `${k} shares`))}</div>`],
    ledger: (x, f) => ['This turn', `<div class="card">${f.sales || f.shipping ? led('Sales', f.sales) : ''}${f.dividends ? led('Dividends', f.dividends) : ''}${f.bankGain ? led('Bank profit', f.bankGain) : ''}${led('Running buildings', -f.runCost || 0)}${led('Running railroads', -f.railCost || 0)}${f.buyCost ? led('Resources bought', -f.buyCost) : ''}${f.shipping ? led('Interstate tax', -f.shipping) : ''}${led('Profit', f.profit, true)}</div>
      <div class="card">${led('Cash now', S.cash, 'cash')}${led('Profit', f.profit)}${f.deposits ? led('Deposits returned', f.deposits) : ''}${f.buildTotal.cash ? led('Building and upgrades', -f.buildTotal.cash) : ''}${f.invest ? led('New bank deposits', -f.invest) : ''}${f.tradeNet ? led('Shares', f.tradeNet) : ''}${led('Cash after turn', f.cash, 'cash')}</div>
      <div class="card"><div class="led t"><span>Coal used</span><span>${f.coalUse + f.railCoal}</span></div>${E.RES.filter(r => f.made[r]).map(r => `<div class="led"><span>${E.RES_NAME[r]} made</span><span>${f.made[r]}</span></div>`).join('')}</div>`],
    events: () => {
      const list = fn => `<div class="card">${Object.keys(E.EVENTS).filter(k => fn(E.EVENTS[k])).map(k => `<button type="button" class="pick" data-a="play:${k}"><strong>${E.EVENTS[k].name}</strong><small>${k === 'kern' ? `${E.EVENTS[k].text} You owe ${usd(E.kernFine(S))}.` : E.EVENTS[k].text}</small></button>`).join('')}</div>`;
      return ['Play an event card', `<h3>Lasts several rounds</h3>${list(d => d.rounds)}<h3>Happens once</h3>${list(d => !d.rounds)}<p class="sub">For cards that remove track, buildings or goods, or block a line, use Edit on what you lost or switch the line off.</p>`];
    },
    choose: id => [E.EVENTS[id].name, `<p>${E.EVENTS[id].pick === 'company' ? 'Which company?' : 'Which industry?'}</p><div class="card">${(E.EVENTS[id].pick === 'company' ? E.COMPANIES : ['rail', ...E.TYPE_KEYS]).map(p => `<button type="button" class="pick" data-a="play:${id}:${p}"><strong>${cap(pickName(p))}</strong></button>`).join('')}</div>`],
    menu: () => ['Game', `<div class="card">${row('Use ore the turn it is mined', 'Off: factories need ore from an earlier turn', toggle('set:sameTurnOre', S.settings.sameTurnOre, 'Use ore the turn it is mined'))}${row('Trading moves the share price', 'Each share bought or sold moves it one step', toggle('set:sharesMovePrice', S.settings.sharesMovePrice, 'Trading moves the share price'))}</div>
      ${S.log.length ? `<h3>Past turns</h3><div class="card">${S.log.map(l => `<div class="led"><span>Turn ${l.turn}</span><span><span class="${l.profit < 0 ? 'loss' : 'gain'}">${signed(l.profit)}</span>, ended with ${usd(l.cash)}</span></div>`).join('')}</div>` : ''}
      ${lastTurn ? btn('reopen', `Go back to turn ${lastTurn.turn}`, 'wide') : ''}${btn('open:reset', 'New game', 'wide')}`],
    reset: () => ['Start a new game?', `<p>This erases turn ${S.turn} and everything you have entered.</p><div class="pair">${btn('close', 'Keep playing')}${btn('newgame', 'Erase and start', 'go')}</div>`],
  };

  // ---- Rendering ---------------------------------------------------------
  function viewSetup() {
    const o = setupOhio ? 1 : 0;
    return `<div class="setup"><h1>Enterprise</h1><p>Pick your character to load your starting cash, goods and buildings.</p>
      <div class="card" style="margin-bottom:12px">${row('Ohio mode', 'Smaller map, fewer starting pieces', toggle('ohio', setupOhio, 'Ohio mode'))}</div>
      <div class="card">${Object.keys(E.CHARACTERS).map(k => {
        const c = E.CHARACTERS[k];
        const gear = [usd(c.cash), `${c.wood} wood`, `${c.coal} coal`, `${c.tracks[o]} tracks`, c.banks && `${c.banks[o]} bank${c.banks[o] > 1 ? 's' : ''}`, ...Object.keys(c.own || {}).map(t => `${c.own[t][o]} ${(c.own[t][o] > 1 ? E.TYPES[t].plural : E.TYPES[t].name).toLowerCase()}`)].filter(Boolean).join(', ');
        return `<button type="button" class="pick" data-a="start:${k}"><strong>${c.name}</strong><small>${c.perk}</small>${k === 'none' ? '' : `<small class="gear">${gear}</small>`}</button>`;
      }).join('')}</div></div>`;
  }
  function render() {
    const focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.a : null;
    if (!S) { $('top').innerHTML = $('bar').innerHTML = ''; $('view').innerHTML = viewSetup(); return refocus(focus); }
    const f = E.forecast(S), bad = f.blocks.length;
    $('top').innerHTML = `<div class="id"><h1><b>Turn ${S.turn}</b> ${S.character === 'none' ? '' : E.CHARACTERS[S.character].name}</h1><button type="button" class="icon" data-a="undo" aria-label="Undo last change" ${undo.length ? '' : 'disabled'}>${icon('undo')}</button><button type="button" class="icon" data-a="open:menu" aria-label="Game menu">${icon('menu')}</button></div>
      <div class="cash"><button type="button" data-a="open:cash" aria-label="Cash ${usd(S.cash)}. Edit">${usd(S.cash)}</button><span>${S.cash >= 1000 ? 'You have $1 million' : `${usd(1000 - S.cash)} to $1 million`}</span></div>
      <div class="goal"><i style="width:${E.clamp(S.cash / 10, 0, 100)}%"></i></div>`;
    $('view').innerHTML = { turn: viewTurn, build: viewBuild, money: viewMoney, events: viewEvents }[tab](f);
    $('bar').innerHTML = `<div class="total"><button type="button" class="sum" data-a="open:ledger" aria-label="Profit ${usd(f.profit)}, cash after turn ${usd(f.cash)}. Show breakdown"><small>Profit</small><small>Cash after</small><b class="${f.profit < 0 ? 'loss' : 'gain'}">${signed(f.profit)}</b><b class="${f.cash < 0 ? 'loss' : ''}">${usd(f.cash)}</b></button>${bad ? btn('problem', 'Fix problem') : btn('end', 'End turn', 'go')}</div>
      <nav aria-label="Screens">${[['turn', 'Turn'], ['build', 'Buildings'], ['money', 'Invest'], ['events', S.events.length ? `Events (${S.events.length})` : 'Events']].map(([k, n]) => `<button type="button" data-a="tab:${k}" ${tab === k ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</nav>`;
    renderSheet(f);
    refocus(focus);
  }
  function refocus(a) {
    if (!a) return;
    const el = [...document.querySelectorAll('[data-a]')].find(x => x.dataset.a === a && !x.disabled);
    if (el) el.focus({ preventScroll: true });
  }
  function renderSheet(f) {
    const d = $('sheet');
    const c = sheet && SHEETS[sheet[0]](sheet[1], f || E.forecast(S));
    if (!c) { sheet = null; if (d.open) d.close(); return; }
    const top = d.scrollTop;
    d.innerHTML = `<div class="sh"><h2 id="sheet-title">${c[0]}</h2><button type="button" class="icon" data-a="close" aria-label="Close">${icon('close')}</button></div><div class="sb">${c[1]}</div>`;
    if (!d.open) { d.showModal(); d.scrollTop = 0; } else d.scrollTop = top;
  }
  const open = (...a) => { sheet = a; render(); $('sheet').scrollTop = 0; };
  const close = () => { sheet = null; $('sheet').close(); };

  // ---- Actions -----------------------------------------------------------
  const int = n => { const v = Math.round(Number(n)); return Number.isFinite(v) ? v : 0; };
  const gkey = i => { const g = S.groups[i]; return { type: g.type, level: g.level, canada: g.canada, power: g.power }; };
  function dropLast(fn) { change(s => { const i = s.plan.builds.findLastIndex(fn); if (i >= 0) s.plan.builds.splice(i, 1); }); }
  const lineRef = i => (i === 'new' ? 'new' : +i);
  function setInvest(ref, fn) {
    change(s => {
      const slot = E.bankSlots(s).find(b => b.ref === ref), i = +ref.slice(1);
      (slot.planned ? s.plan.builds[i] : s.banks[i]).invest = E.clamp(fn(slot.invest), 0, E.BANK.max[slot.level - 1]);
    });
  }
  const A = {
    ohio() { setupOhio = !setupOhio; render(); },
    start(k) { S = E.newGame(k, setupOhio); undo = []; lastTurn = null; tab = 'turn'; save(); render(); scrollTo(0, 0); if (S.lines.length) toast('Split your track into its real lines on the Buildings tab.'); },
    tab(t) { tab = t; render(); scrollTo(0, 0); },
    open, close,
    undo() { if (undo.length) { S = undo.pop(); save(); render(); } },
    bonus(r) { change(s => { s.plan.bonus = s.plan.bonus === r ? null : r; }); },
    buy(r, n) { change(s => { s.plan.buy[r] = Math.max(0, s.plan.buy[r] + +n); }); },
    run(i, n) { change(s => { s.groups[i].run += +n; }); },
    line(i) { change(s => { s.lines[i].use = !s.lines[i].use; }); },
    sell(r, n) { const f = E.forecast(S); change(s => { s.sell[r] = Math.max(0, f.sold[r] + +n); }); },
    sellall(r) { change(s => { s.sell[r] = s.sell[r] === 'all' ? 0 : 'all'; }); },
    ship(n) { change(s => { s.plan.shipments = Math.max(0, s.plan.shipments + +n); }); },
    psales(n) { const u = E.forecast(S).units; change(s => { s.plan.powerSales = E.clamp(Math.min(s.plan.powerSales, u) + +n, 0, u); }); },
    market(r, n) { change(s => { const p = E.priceSet(s); p[r] = Math.max(0, p[r] + +n); }); },
    upgrade(i) { change(s => { s.plan.builds.push({ kind: 'upgrade', ...gkey(i) }); }); },
    unupgrade(i) { const k = gkey(i); dropLast(b => b.kind === 'upgrade' && E.sameGroup(b, k)); },
    build(t) { change(s => { s.plan.builds.push({ kind: 'build', type: t }); }); },
    unbuild(t) { dropLast(b => b.kind === 'build' && b.type === t); },
    unplan(i) { change(s => { s.plan.builds.splice(+i, 1); }); },
    roll(t, n) { change(s => { s.plan.rolls[t] = Math.max(0, s.plan.rolls[t] + +n); }); },
    addfree(t) { change(s => { E.addBuildings(s, { type: t, level: 1 }, 1); }); toast(`${E.TYPES[t].name} added.`); close(); },
    track(l) { change(s => { s.plan.builds.push({ kind: 'track', line: lineRef(l) }); }); },
    untrack(l) { dropLast(b => b.kind === 'track' && b.line === lineRef(l)); },
    addline(n) { change(s => { s.lines.push({ tracks: +n, use: true }); }); close(); },
    ltrack(i, n) { change(s => { s.lines[i].tracks += +n; if (!s.lines[i].tracks) dropLine(s, +i); }); },
    split(i) { change(s => { s.lines[i].tracks--; s.lines.push({ tracks: 1, use: true }); }); toast('One track moved to a new line at the bottom.'); },
    gcount(i, n) { change(s => { const k = gkey(i); if (+n > 0) E.addBuildings(s, k, 1); else E.removeBuilding(s, k); }); },
    move(i, what) {
      const k = gkey(i), ch = what === 'up' ? { level: k.level + 1 } : what === 'down' ? { level: k.level - 1 } : { [what]: !k[what] };
      change(s => { E.moveBuilding(s, k, ch); });
      const left = S.groups.findIndex(g => E.sameGroup(g, k));
      if (left < 0) close(); else { sheet = ['group', left]; render(); }
      toast('One building moved.');
    },
    buybank() { change(s => { s.plan.builds.push({ kind: 'bank', invest: 0 }); }); },
    bankup(i) { change(s => { s.plan.builds.push({ kind: 'bankup', i: +i }); }); },
    unbankup(i) { dropLast(b => b.kind === 'bankup' && b.i === +i); },
    invest(ref, n) { setInvest(ref, v => v + +n); },
    investmax(ref) { setInvest(ref, v => (v === E.BANK.max[E.bankSlots(S).find(b => b.ref === ref).level - 1] ? 0 : 99)); },
    deposit(i, n) { change(s => { s.banks[i].deposit = Math.max(0, s.banks[i].deposit + +n); }); },
    halve(i) { change(s => { s.banks[i].deposit = Math.floor(s.banks[i].deposit / 2); }); },
    dropbank(i) { change(s => { s.banks.splice(+i, 1); s.plan.builds = s.plan.builds.filter(b => b.kind !== 'bankup' || b.i !== +i).map(b => (b.kind === 'bankup' && b.i > +i ? { ...b, i: b.i - 1 } : b)); }); close(); },
    price(k, n) { change(s => { s.stocks[k].step += +n; }); },
    trade(k, n) { change(s => { s.plan.trades[k] += +n; }); },
    shares(k, n) { change(s => { s.stocks[k].shares += +n; }); },
    cash(n) { change(s => { s.cash += +n; }); },
    res(r, n) { change(s => { s.res[r] = Math.max(0, s.res[r] + +n); }); },
    mono(r) { change(s => { s.monopoly[r] = !s.monopoly[r]; }); },
    power() { change(s => { s.power = !s.power; }); },
    play(id, pick) {
      if (E.EVENTS[id].pick && !pick) return open('choose', id);
      change(s => { E.playEvent(s, id, pick); });
      if (id === 'war') return open('prices');
      close(); toast(`${E.EVENTS[id].name} applied.`, btn('undo', 'Undo'));
    },
    rounds(i, n) { change(s => { s.events[i].rounds += +n; }); },
    endevent(i) { change(s => { s.events.splice(+i, 1); }); },
    set(k) { change(s => { s.settings[k] = !s.settings[k]; }); },
    problem() {
      const at = E.forecast(S).blocks[0].step;
      if (sheet) close();
      tab = 'turn'; render();
      const n = document.querySelector('.note.bad');
      if (n) n.scrollIntoView({ block: 'center' }); else scrollTo(0, 0);
      return at;
    },
    end() {
      const before = E.clone(S), f = E.forecast(S);
      if (f.blocks.length) return;
      change(s => E.endTurn(s));
      lastTurn = before; save();
      tab = 'turn'; render(); scrollTo(0, 0);
      toast(`Turn ${before.turn} done: ${signed(f.profit)}, cash ${usd(S.cash)}.`, btn('undo', 'Undo'));
    },
    reopen() { const t = lastTurn; change(() => E.clone(t)); lastTurn = null; save(); close(); render(); },
    newgame() { close(); S = null; undo = []; lastTurn = null; localStorage.removeItem(KEY); $('toast').innerHTML = ''; render(); scrollTo(0, 0); },
  };
  /** Remove a line and keep planned track pointing at the right lines. */
  function dropLine(s, i) {
    s.lines.splice(i, 1);
    s.plan.builds = s.plan.builds.filter(b => b.kind !== 'track' || b.line !== i).map(b => (b.kind === 'track' && b.line !== 'new' && b.line > i ? { ...b, line: b.line - 1 } : b));
  }

  document.addEventListener('click', e => {
    if (e.target === $('sheet')) return close();
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const [fn, ...args] = b.dataset.a.split(':');
    if (b.closest('#toast')) $('toast').innerHTML = '';
    A[fn](...args);
  });
  // Typed amounts
  document.addEventListener('change', e => {
    const k = e.target.dataset.c; if (!k) return;
    const [what, arg] = k.split(':'), v = int(e.target.value);
    change(s => {
      if (what === 'cash') s.cash = v;
      if (what === 'res') s.res[arg] = Math.max(0, v);
      if (what === 'deposit') s.banks[arg].deposit = Math.max(0, v);
    });
  });
  document.addEventListener('focusin', e => { if (e.target.dataset.c) e.target.select(); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.c) { e.preventDefault(); e.target.blur(); if (sheet) close(); } });
  $('sheet').addEventListener('close', () => { sheet = null; });

  load(); render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
