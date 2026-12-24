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
    undo: '<path d="M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

  // ---- State -------------------------------------------------------------
  let S = null, undo = [], lastTurn = null, tab = 'turn', sheet = null, draft = null, toastTimer, setupOhio = false;
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.S && d.S.v <= 5) {
        S = E.normalize(E.migrate(d.S));
        undo = (d.undo || []).map(E.migrate);
        lastTurn = d.lastTurn ? E.migrate(d.lastTurn) : null;
      }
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
  const tags = g => [g.cut && 'cut off', g.canada && 'Canada', g.power && 'your states'].filter(Boolean).join(', ');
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
    const start = `<div class="card">${income.join('')}
      <div class="row"><div><strong>Free resource</strong></div><div class="pair" role="group" aria-label="Free resource">${['wood', 'coal'].map(r => `<button type="button" class="btn ${p.bonus === r ? 'on' : ''}" aria-pressed="${p.bonus === r}" data-a="bonus:${r}">1 ${low(r)}</button>`).join('')}</div></div>
      ${row('Buy coal to run factories', p.earlyCoal ? `Costs ${usd(f.coalCost)}` : `${usd(E.buyPrice(S, 'coal'))} each`, step('coal', p.earlyCoal, 0, E.buyLimit(S, 'coal'), 'coal'))}</div>`;

    const prod = S.groups.map((g, i) => {
      const T = E.TYPES[g.type], out = g.run * E.outputOf(S, g.type, g.level, g), c = { cash: g.run * E.runCash(S, g.type, g), coal: g.run * (T.run.coal || 0) };
      const sub = g.cut ? (T.uses ? `No ${low(T.uses)} can reach it` : g.run ? `Up to ${out} ${low(T.makes)}, stuck there, costs ${costText(c)}` : 'Not running') : g.run ? `${T.uses ? `Up to ${out}` : `+${out}`} ${low(T.makes)}, costs ${costText(c)}` : 'Not running';
      return row(`${g.count === 1 ? T.name : T.plural} ${dots(g.level)}`, `${tags(g) ? cap(tags(g)) + '. ' : ''}${sub}`, step(`run:${i}`, `${g.run}<small>/${g.count}</small>`, 0, g.cut && T.uses ? 0 : g.count, `${T.plural} level ${g.level} running`));
    }).join('');
    const cities = `<div class="card">${[['major', 'Major cities', 'Each buys 10 steel and 10 refined oil'], ['minor', 'Minor cities', `Each buys ${E.minorBuys(S)} wood and ${E.minorBuys(S)} coal`]].map(([k, n, t]) => row(n, S.cities[k] > E.reachable(S, k) ? `${S.cities[k] - E.reachable(S, k)} cut off, ${E.reachable(S, k)} you can reach` : t, step(`city:${k}`, S.cities[k], 0, 20, n.toLowerCase()))).join('')}</div>`;
    const cuts = `<div class="card">${S.cuts.map(c => {
      const pile = E.RES.filter(r => f.stuck[c.id][r]).map(r => `${f.stuck[c.id][r]} ${low(r)}`).join(', ');
      return `<div class="group"><div class="head"><div><strong>${cap(cutList(c)) || 'Goods only'}</strong><span class="sub">${pile ? `Stuck after this turn: ${pile}` : 'No goods stuck'}</span></div></div>
        <div class="row" style="padding:8px 0 0"><div>${c.rounds ? 'Rounds left' : 'Until you reconnect it'}</div>${btn(`reconnect:${c.id}`, 'Reconnect')}${c.rounds ? step(`cutrounds:${c.id}`, c.rounds, 1, 9, 'rounds cut off') : ''}</div></div>`;
    }).join('')}${row(S.cuts.length ? 'Another line cut off?' : 'Is a line cut off?', 'By derailing, bandits, storms or a trade ban', btn('newcut:0', 'Set up'))}</div>`;

    const sell = E.SELLABLE.map(r => {
      const have = Math.max(0, f.have[r]), limit = E.sellLimit(S, r), most = Math.min(have, limit), isAll = S.sell[r] === 'all';
      const why = have > limit ? `Cities take ${limit} of ${have}` : f.kept[r] ? `Keeping ${f.kept[r]} for building` : '';
      return `<div class="row"><div><strong>${E.RES_NAME[r]}</strong><small>${usd(E.sellPrice(S, r))} each${f.soldValue[r] ? `, <span class="gain">${signed(f.soldValue[r])}</span>` : ''}</small>${why ? `<small>${why}</small>` : ''}</div>
        <button type="button" class="btn ${isAll ? 'on' : ''}" aria-pressed="${isAll}" aria-label="Always sell all ${low(r)}" data-a="sellall:${r}">All</button>${step(`sell:${r}`, `${f.sold[r]}<small>/${most}</small>`, 0, most, `${low(r)} to sell`)}</div>`;
    }).join('');
    const extra = (E.active(S, 'interstate') ? row('Interstate shipments', '$1k tax each', step('ship', p.shipments, 0, 99, 'shipments')) : '') +
      (S.power ? row('Units sold in your states', 'Political Power pays $1k more each', step('psales', Math.min(p.powerSales, f.units), 0, f.units, 'units sold in your states')) : '');

    const slots = E.bankSlots(S), traded = E.COMPANIES.filter(k => p.trades[k]);
    const inv = (slots.length ? row('Bank deposits', `Pays out next turn`, `<span class="amt">${usd(f.invest)}</span>`) : '') + (traded.length ? row('Shares', traded.map(k => `${p.trades[k] > 0 ? 'Buy' : 'Sell'} ${Math.abs(p.trades[k])} ${k}`).join(', '), `<span class="amt">${signed(f.tradeNet)}</span>`) : '');

    return holdings(f) +
      section('Start of turn', '', notes(f, ['start']) + start) +
      section('Production', f.runCost ? costText({ cash: f.runCost, coal: f.coalUse }) : '', notes(f, ['produce']) + `<div class="card">${prod || '<p class="empty">No buildings yet. Add them on the Buy tab.</p>'}</div>`) +
      section('Connected cities', '', (S.cities.major + S.cities.minor ? '' : '<p class="note">Add the cities you are connected to. You can only sell and buy through them.</p>') + cities) +
      section('Cut-off railroads', '', cuts) +
      section('Sell', f.sales ? signed(f.sales) : '', notes(f, ['sell']) + `<div class="card">${sell}${extra}${row('Sell prices', 'Update when the market moves', btn('open:prices', 'Change'))}</div>`) +
      section('Buy', f.spend ? signed(-f.spend) : '', notes(f, ['buy']) + `<div class="card">${row(p.builds.length ? `${p.builds.length} planned` : 'Nothing planned', `${usd(f.cashToSpend)} to spend after selling`, btn('tab:build', 'Open'))}</div>`) +
      section('Invest', '', notes(f, ['invest']) + `<div class="card">${inv}${row('Banks and shares', '', btn('tab:money', 'Open'))}</div>`);
  }
  /** "2 iron mines, 1 major city" for everything behind a cut. */
  const cutList = c => [...S.groups.filter(g => g.cut === c.id).map(g => `${g.count} ${(g.count > 1 ? E.TYPES[g.type].plural : E.TYPES[g.type].name).toLowerCase()}`),
    ...['major', 'minor'].filter(k => c[k]).map(k => `${c[k]} ${k} ${c[k] > 1 ? 'cities' : 'city'}`)].join(', ');
  function buildName(b) {
    if (b.kind === 'upgrade') return `${E.TYPES[b.type].name} to level ${b.level + 1}`;
    if (b.kind === 'build') return `New ${E.TYPES[b.type].name.toLowerCase()}`;
    if (b.kind === 'track') return 'New track';
    if (b.kind === 'bank') return 'New bank';
    return `Bank ${b.i + 1} to level ${S.banks[b.i].level + 1}`;
  }

  // ---- Buy -----------------------------------------------------------------
  /** Try an item on top of the plan: what it would be short of, and what it would auto-buy. */
  function tryItem(f, item) {
    const s = E.clone(S);
    s.plan.builds.push(item);
    const g = E.forecast(s), block = g.blocks.find(b => b.step === 'buy');
    const extra = E.SELLABLE.filter(r => g.auto[r] > f.auto[r]).map(r => `${g.auto[r] - f.auto[r]} ${low(r)}`);
    const short = g.spend - Math.max(0, g.cashToSpend);
    return { bad: block ? (short > 0 ? `Short ${usd(short)}` : block.text) : '', auto: extra.length ? `Also buys ${extra.join(' and ')} for ${usd(g.autoCost - f.autoCost)}` : '' };
  }
  function buyButton(f, a, label, item, off) {
    const t = tryItem(f, item), c = E.itemCost(S, item), roll = E.itemRolls(S, item);
    if (roll) c.cash += roll;
    return `<button type="button" class="btn upg ${t.bad ? 'cant' : ''}" data-a="${a}" ${off || t.bad ? 'disabled style="opacity:1"' : ''}><span>${label}<small>${off ? 'All of these are planned' : t.bad || t.auto || (roll ? 'Includes the first roll' : 'Tap to add')}</small></span><span>${costText(c)}</span></button>`;
  }
  const rollText = (t, canada) => (E.rollNeeded(S, t, canada) === 1 ? 'a 1' : `1-${E.rollNeeded(S, t, canada)}`);
  function cartItem(b, i) {
    const head = row(buildName(b), b.gaveUp ? 'Not built' : costText(E.itemCost(S, b)), btn(`unplan:${i}`, 'Remove', 'plain'));
    if (b.kind !== 'build' || !E.TYPES[b.type].roll) return head;
    const need = E.rollNeeded(S, b.type, b.canada), each = E.rollCost(S, b.type, b.canada), tries = b.tries || 1;
    const where = `<p id="where${i}">Is it in Canada?</p><div class="pair" role="group" aria-labelledby="where${i}">${[[0, 'No, in the US'], [1, 'Yes, in Canada']].map(([v, n]) => `<button type="button" class="btn ${!!b.canada === !!v ? 'on' : ''}" aria-pressed="${!!b.canada === !!v}" data-a="where:${i}:${v}">${n}</button>`).join('')}</div>`;
    const dice = `<div class="dice"><div class="faces" aria-hidden="true">${[1, 2, 3, 4, 5, 6].map(n => `<i class="${n <= need ? 'hit' : ''}">${n}</i>`).join('')}</div><p><strong>Roll ${rollText(b.type, b.canada)} to build.</strong> ${usd(each)} a try, about ${6 / need} tries on average.</p></div>
      ${row('Tries paid', signed(-E.itemRolls(S, b)), step(`tries:${i}`, tries, 1, 99, 'tries'))}${row('Gave up', 'Pay for the rolls only', toggle(`gaveup:${i}`, b.gaveUp, 'Gave up'))}`;
    return `${head}<div class="where">${where}</div>${dice}`;
  }
  function comparison(f) {
    const c = E.compare(S, f), a = c.now, b = c.after;
    const line = (n, k, sign = 1) => (a[k] || b[k] ? `<tr><th scope="row">${n}</th><td>${signed(sign * a[k] || 0)}</td><td>${signed(sign * b[k] || 0)}</td></tr>` : '');
    const left = E.SELLABLE.filter(r => b.unsold[r]).map(r => `${b.unsold[r]} ${low(r)}`).join(' and ');
    const verdict = c.gain > 0 ? `<span class="gain">${signed(c.gain)} a turn.</span>${c.turns ? ` Pays for itself in ${c.turns} turn${c.turns > 1 ? 's' : ''}.` : ''}` : c.gain < 0 ? `<span class="loss">${signed(c.gain)} a turn.</span> This plan lowers your regular profit.` : S.plan.builds.length ? 'This plan does not change your regular profit.' : 'Add something below to see the difference.';
    return `<div class="card"><table class="cmp"><thead><tr><td></td><th scope="col">Now</th><th scope="col">After buying</th></tr></thead><tbody>${line('Sales', 'sales')}${line('Running costs', 'running', -1)}${line('Coal bought', 'coalCost', -1)}${line('Dividends', 'dividends')}${line('Bank profit', 'bank')}
      <tr class="t"><th scope="row">Profit</th><td>${signed(a.profit)}</td><td class="${c.gain > 0 ? 'gain' : c.gain < 0 ? 'loss' : ''}">${signed(b.profit)}</td></tr></tbody></table><p class="verdict">${verdict}${left ? ` ${left} would go unsold each turn, so connect more cities.` : ''}</p></div>
      <p class="under">A regular turn sells what it makes and buys any coal it lacks. Goods you already hold are not counted${S.events.length ? '. Event cards in play are' : ''}${S.cuts.length ? '. Cut-off buildings count as idle' : ''}.</p>`;
  }
  function viewBuild(f) {
    const p = S.plan;
    const autos = E.SELLABLE.filter(r => f.auto[r]).map(r => row(`${f.auto[r]} ${low(r)}`, 'Bought for you, to build with', `<span class="amt">${usd(f.auto[r] * E.buyPrice(S, r))}</span>`)).join('');
    const extras = E.SELLABLE.filter(r => p.extra[r]).map(r => `${p.extra[r]} ${low(r)}`).join(', ');
    const cart = `${p.builds.map((b, i) => `<div class="card">${cartItem(b, i)}</div>`).join('')}<div class="card">${p.builds.length ? '' : '<p class="empty">Nothing yet. Pick upgrades and buildings below.</p>'}${autos}${row('Extra resources', extras || 'To keep for later', btn('open:buy', extras ? 'Change' : 'Buy'))}</div>`;

    const goods = E.RES.filter(r => f.res[r] > 0).map(r => `${f.res[r]} ${low(r)}`).join(', ');
    const left = `<div class="card">${led('Cash after selling', f.cashToSpend, 'cash')}${f.need.cash ? led('Buildings and upgrades', -f.need.cash) : ''}${f.rollTotal ? led('Dice rolls', -f.rollTotal) : ''}${f.autoCost ? led('Missing materials', -f.autoCost) : ''}${f.extraCost ? led('Extra resources', -f.extraCost) : ''}${f.invest ? led('Bank deposits', -f.invest) : ''}${f.tradeNet ? led('Shares', f.tradeNet) : ''}${led('Cash left', f.cash, 'cash')}<div class="led"><span>Goods left</span><span class="right">${goods || 'None'}</span></div></div>`;

    const owned = E.TYPE_KEYS.filter(t => S.groups.some(g => g.type === t));
    const rest = E.TYPE_KEYS.filter(t => !owned.includes(t));
    const count = t => p.builds.filter(b => b.kind === 'build' && b.type === t).length;
    const newButton = t => buyButton(f, `build:${t}`, `Build ${count(t) ? 'another' : 'one'}`, { kind: 'build', type: t }) + (E.TYPES[t].roll ? `<p class="sub hint">Goes outside a city. Roll ${rollText(t)}, ${usd(E.rollCost(S, t))} a try</p>` : '<p class="sub hint">Goes inside a city. No roll needed</p>') + (count(t) ? `<div class="planned"><span>${count(t)} new planned</span>${btn(`unbuild:${t}`, 'Undo one', 'plain')}</div>` : '');
    const cards = owned.map(t => {
      const T = E.TYPES[t];
      const groups = S.groups.map((g, i) => {
        if (g.type !== t) return '';
        const up = E.upgradeCost(S, t, g.level), planned = p.builds.filter(b => b.kind === 'upgrade' && E.sameGroup(b, g)).length;
        const gain = up ? E.outputOf(S, t, g.level + 1, g) - E.outputOf(S, t, g.level, g) : 0;
        return `<div class="group"><div class="head"><div><strong>${g.count} × ${dots(g.level)}${gname(g)}</strong></div>${btn(`open:group:${i}`, 'Edit', 'plain')}</div>
          <div class="facts"><div>${E.outputOf(S, t, g.level, g)} ${low(T.makes)}<small>makes each</small></div><div>${costText({ cash: E.runCash(S, t, g), coal: T.run.coal })}<small>to run each</small></div><div>${T.store[g.level - 1]}<small>storage each</small></div></div>
          ${up ? buyButton(f, `upgrade:${i}`, `Upgrade one: +${gain} ${low(T.makes)} a turn`, { kind: 'upgrade', type: t, level: g.level, canada: g.canada, power: g.power, cut: g.cut }, planned >= g.count) : '<p class="sub">Top level</p>'}
          ${planned ? `<div class="planned"><span>${planned} upgrade${planned > 1 ? 's' : ''} planned</span>${btn(`unupgrade:${i}`, 'Undo one', 'plain')}</div>` : ''}</div>`;
      }).join('');
      return `<div class="card"><div class="type">${icon(T.makes)}<h3>${T.plural}</h3>${btn(`open:new:${t}`, 'Info', 'plain')}</div>${groups}<div class="group">${newButton(t)}</div></div>`;
    }).join('');
    const others = rest.map(t => `<div class="card"><div class="type">${icon(E.TYPES[t].makes)}<h3>${E.TYPES[t].name}</h3>${btn(`open:new:${t}`, 'Info', 'plain')}</div><div class="group">${newButton(t)}</div></div>`).join('');

    const planned = p.builds.filter(b => b.kind === 'track').length, full = S.tracks + planned >= E.trackCap(S);
    const rail = section('Railroads', `Limit ${E.trackCap(S)}`, `<div class="card"><div class="group"><div class="head"><div><strong>${S.tracks} track${S.tracks === 1 ? '' : 's'}</strong><span class="sub">Free to use</span></div>${btn('open:tracks', 'Edit', 'plain')}</div>
      <div style="margin-top:8px">${full ? '<p class="sub">No track left to build</p>' : buyButton(f, 'track', 'Build one track', { kind: 'track' })}</div>
      ${planned ? `<div class="planned"><span>${planned} planned</span>${btn('untrack', 'Undo one', 'plain')}</div>` : ''}</div></div>`);
    return section('Buying this turn', '', notes(f, ['buy', 'invest']) + cart) + section('Left over', '', left) + section('Profit each turn', '', comparison(f)) +
      (cards ? section('Your buildings', '', cards) : '') + (others ? section(cards ? 'Other buildings' : 'Buildings', '', others) : '') + rail;
  }

  // ---- Banks and shares --------------------------------------------------
  function viewMoney(f) {
    const p = S.plan;
    const banks = E.bankSlots(S).map(b => {
      const real = !b.planned, i = +b.ref.slice(1), src = real ? S.banks[i] : null, max = E.BANK.max[b.level - 1];
      const up = real && b.level === src.level ? E.upgradeCost(S, 'bank', src.level) : null;
      return `<div class="group"><div class="head"><div><strong>${real ? `Bank ${i + 1}` : 'New bank'}</strong> ${dots(b.level)}<span class="sub">${real && src.deposit ? `Pays ${usd(E.bankPayout(src))} this turn` : 'Nothing to collect this turn'}</span></div>${real ? btn(`open:bank:${i}`, 'Edit', 'plain') : btn(`unplan:${i}`, 'Remove', 'plain')}</div>
        <div class="row" style="padding:8px 0"><div><strong>Deposit</strong><small>Limit ${usd(max)}, returns ${usd(E.bankReturn(b.invest))}</small></div>${btn(`investmax:${b.ref}`, 'Max', b.invest === max ? 'on' : '')}<div class="step"><button type="button" data-a="invest:${b.ref}:-1" aria-label="Deposit less" ${b.invest <= 0 ? 'disabled' : ''}>−</button><output>${usd(b.invest)}</output><button type="button" data-a="invest:${b.ref}:1" aria-label="Deposit more" ${b.invest >= max ? 'disabled' : ''}>+</button></div></div>
        ${up ? buyButton(f, `bankup:${i}`, `Upgrade: limit ${usd(E.BANK.max[src.level])}`, { kind: 'bankup', i }) : real && b.level > src.level ? `<div class="planned"><span>Upgrade planned</span>${btn(`unbankup:${i}`, 'Undo', 'plain')}</div>` : ''}</div>`;
    }).join('');
    const shares = E.COMPANIES.map(k => {
      const st = S.stocks[k], t = p.trades[k], cash = E.tradeCash(S, st.step, t);
      return `<div class="group"><div class="head"><div><strong>${k}</strong><span class="sub">You own ${st.shares}, paying ${usd(st.shares * E.DIVIDEND[st.step])} a turn</span></div>${btn(`open:stock:${k}`, 'Edit', 'plain')}</div>
        <div class="row" style="padding:8px 0"><div><strong>Price ${usd(E.SHARE_PRICE[st.step])}</strong><small>Dividend ${usd(E.DIVIDEND[st.step])}</small></div>${step(`price:${k}`, st.step + 1, 1, E.maxStep(S) + 1, `price step for ${k}`)}</div>
        <div class="row" style="padding:8px 0 0"><div><strong>${t > 0 ? `Buy ${t}` : t < 0 ? `Sell ${-t}` : 'Buy or sell'}</strong><small class="${cash < 0 ? 'loss' : cash > 0 ? 'gain' : ''}">${t ? signed(cash) : 'This turn'}</small></div>${step(`trade:${k}`, t, -st.shares, E.maxShares(S) - st.shares, `${k} shares`)}</div></div>`;
    }).join('');
    const note = notes(f, ['invest', 'buy']);
    return (note ? `<section>${note}</section>` : '') +
      section('Banks', `Return ${E.BANK.percent / 100}x next turn, rounded up`, `<div class="card">${banks}<div class="group">${buyButton(f, 'buybank', 'Build a bank', { kind: 'bank', invest: 0 })}<p class="sub hint">Goes inside a city. Each city holds one bank</p></div></div>`) +
      section('Shares', `Up to ${E.maxShares(S)} per company`, `<div class="card">${shares}</div>`);
  }

  // ---- Events ------------------------------------------------------------
  const pickName = p => E.TYPES[p] ? E.TYPES[p].plural.toLowerCase() : p;
  function viewEvents() {
    const act = S.events.map((e, i) => {
      const d = E.EVENTS[e.id];
      return `<div class="group"><div class="head"><div><strong>${d.name}${e.pick ? `: ${pickName(e.pick)}` : ''}</strong><span class="sub">${d.text}</span></div></div>
        <div class="row" style="padding:8px 0 0"><div>Rounds left</div>${btn(`endevent:${i}`, 'End', 'plain')}${step(`rounds:${i}`, e.rounds, 1, 9, 'rounds left')}</div></div>`;
    }).join('');
    const mono = E.SELLABLE.map(r => row(E.RES_NAME[r], `Sells for ${usd(E.MONOPOLY[r])} more`, toggle(`mono:${r}`, S.monopoly[r], `${E.RES_NAME[r]} monopoly`))).join('');
    return section('Active events', '', `<div class="card">${act || '<p class="empty">Nothing in play. Costs and prices are normal.</p>'}<div class="group">${btn('open:events', 'Play an event card', 'go wide')}</div></div>`) +
      section('Political Power', '', `<div class="card">${row('I own every building in a state color', 'Strikes do not affect you, except the national strike. Mark buildings in those states with Edit on the Buy tab.', toggle('power', S.power, 'Political Power'))}</div>`) +
      section('Monopolies', 'Own 80%, at least 5', `<div class="card">${mono}</div>`);
  }

  // ---- Sheets ------------------------------------------------------------
  const field = (a, value, label) => `<div class="num">${btn(`${a}:-1`, '−')}<input type="number" inputmode="numeric" aria-label="${label}" data-c="${a}" value="${value}">${btn(`${a}:1`, '+')}</div>`;
  const quick = (a, ns, f = n => (n > 0 ? '+' : '−') + Math.abs(n)) => `<div class="chips">${ns.map(n => btn(`${a}:${n}`, f(n))).join('')}</div>`;
  const SHEETS = {
    cash: () => ['Cash on hand', `<p>In thousands. Use this for deals, tariffs and corrections.</p>${field('cash', S.cash, 'Cash in thousands')}${quick('cash', [-10, -5, 5, 10])}`],
    res: r => [E.RES_NAME[r], `<p>Correct what you hold now, for trades or lost goods.</p>${field(`res:${r}`, S.res[r], E.RES_NAME[r])}${quick(`res:${r}`, [-5, -3, 3, 5])}`],
    buy: () => ['Extra resources', `<p>Bought after you sell, to keep for later. Materials for buildings are bought for you, so you don't need to add them here.</p><div class="card">${E.SELLABLE.map(r => { const l = E.buyLimit(S, r), used = E.forecast(S).auto[r] + (r === 'coal' ? S.plan.earlyCoal : 0); return row(E.RES_NAME[r], `${usd(E.buyPrice(S, r))} each, cities sell ${l}`, step(`buy:${r}`, S.plan.extra[r], 0, Math.max(0, l - used), low(r))); }).join('')}</div><p class="sub">Each major city sells 5 steel and 5 refined oil. Each minor city sells 3 wood and 3 coal.</p>`],
    prices: () => ['Sell prices', `<p>Set the market price on the board. Your bonuses are added for you.</p><div class="card">${E.SELLABLE.map(r => {
      const m = E.priceSet(S)[r], y = E.sellPrice(S, r), [lo, hi] = E.PRICE_TRACK[r];
      return row(E.RES_NAME[r], `${usd(lo)} to ${usd(hi)}${y > m ? `. You get ${usd(y)}` : ''}`, `<div class="step"><button type="button" data-a="market:${r}:-1" aria-label="Lower ${low(r)} price" ${m <= lo ? 'disabled' : ''}>−</button><output>${usd(m)}</output><button type="button" data-a="market:${r}:1" aria-label="Raise ${low(r)} price" ${m >= hi ? 'disabled' : ''}>+</button></div>`);
    }).join('')}</div><p class="sub">Each major city buys up to 10 steel and 10 refined oil. Each minor city buys up to ${['weyerhaeuser', 'carter'].includes(S.character) ? 8 : 3} wood and ${['weyerhaeuser', 'carter'].includes(S.character) ? 8 : 3} coal.</p>`],
    new: t => {
      const T = E.TYPES[t];
      return [T.plural, `<div class="card">${T.out.map((o, i) => `<div class="led"><span>${dots(i + 1)}Level ${i + 1}</span><span class="right">${i ? costText(E.upgradeCost(S, t, i)) : costText(E.buildCost(S, t))}<br>makes ${o}, stores ${T.store[i]}</span></div>`).join('')}<div class="led"><span>Running cost</span><span>${costText({ cash: E.runCash(S, t), coal: T.run.coal })}</span></div>${T.uses ? `<div class="led"><span>Uses</span><span>1 ${low(T.uses)} per ${low(T.makes)}</span></div>` : ''}${T.roll ? `<div class="led"><span>Built outside a city</span><span class="right">Roll ${rollText(t)}<br>${usd(E.rollCost(S, t))} a try, plus the building</span></div>` : '<div class="led"><span>Built inside a city</span><span>No roll, never in Canada</span></div>'}</div>
        <div class="card">${row('Already own one?', 'Add it without paying', btn(`addfree:${t}`, 'Add free'))}</div>`];
    },
    group: i => {
      const g = S.groups[i]; if (!g) return null;
      const T = E.TYPES[g.type];
      return [`${T.plural}, level ${g.level}`, `<p>These corrections are free.</p><div class="card">${row('How many you own', cap(tags(g)) || '', step(`gcount:${i}`, g.count, 0, 99, T.plural.toLowerCase()))}</div>
        <div class="card">${T.roll ? row('In Canada', 'Federal acts do not apply', btn(`move:${i}:canada`, g.canada ? 'Move one out' : 'Move one in')) : ''}${row('In a state color you own', 'Costs $1k less with Political Power', btn(`move:${i}:power`, g.power ? 'Move one out' : 'Move one in'))}
        ${g.level < 3 ? row('Raise one level', '', btn(`move:${i}:up`, 'Raise one')) : ''}${g.level > 1 ? row('Lower one level', '', btn(`move:${i}:down`, 'Lower one')) : ''}</div>`];
    },
    tracks: () => ['Railroad tracks', `<p>This correction is free. Use it for bandits, storms and deals.</p><div class="card">${row('You own', `Limit ${E.trackCap(S)}`, step('tracks', S.tracks, 0, E.trackCap(S), 'tracks'))}</div>`],
    bank: i => S.banks[i] ? [`Bank ${+i + 1}`, `<div class="card">${row('Deposit inside', 'Money waiting to pay out', '')}</div>${field(`deposit:${i}`, S.banks[i].deposit, 'Deposit in thousands')}<div class="chips">${btn(`halve:${i}`, 'Halve deposit')}${btn(`dropbank:${i}`, 'Remove bank')}</div>`] : null,
    stock: k => [`${k} shares`, `<p>Free correction, for shares from event cards or deals.</p><div class="card">${row('You own', '', step(`shares:${k}`, S.stocks[k].shares, 0, E.maxShares(S), `${k} shares`))}</div>`],
    ledger: (x, f) => ['This turn', `<div class="card">${f.sales || f.shipping ? led('Sales', f.sales) : ''}${f.dividends ? led('Dividends', f.dividends) : ''}${f.bankGain ? led('Bank profit', f.bankGain) : ''}${led('Running buildings', -f.runCost || 0)}${f.coalCost ? led('Coal bought', -f.coalCost) : ''}${f.shipping ? led('Interstate tax', -f.shipping) : ''}${led('Profit', f.profit, true)}</div>
      <div class="card">${led('Cash now', S.cash, 'cash')}${led('Profit', f.profit)}${f.deposits ? led('Deposits returned', f.deposits) : ''}${f.spend ? led('Buying', -f.spend) : ''}${f.invest ? led('New bank deposits', -f.invest) : ''}${f.tradeNet ? led('Shares', f.tradeNet) : ''}${led('Cash after turn', f.cash, 'cash')}</div>
      <div class="card"><div class="led t"><span>Coal used</span><span>${f.coalUse}</span></div>${E.RES.filter(r => f.made[r]).map(r => `<div class="led"><span>${E.RES_NAME[r]} made</span><span>${f.made[r]}</span></div>`).join('')}</div>`],
    events: () => {
      const list = fn => `<div class="card">${Object.keys(E.EVENTS).filter(k => fn(E.EVENTS[k])).map(k => `<button type="button" class="pick" data-a="play:${k}" data-find="${`${E.EVENTS[k].name} ${E.EVENTS[k].text}`.toLowerCase()}"><strong>${E.EVENTS[k].name}</strong><small>${k === 'kern' ? `${E.EVENTS[k].text} You owe ${usd(E.kernFine(S))}.` : E.EVENTS[k].text}</small></button>`).join('')}</div>`;
      return ['Play an event card', `<input type="search" id="find" placeholder="Search cards" aria-label="Search event cards" autocomplete="off" enterkeyhint="search"><div class="found"><h3>Lasts several rounds</h3>${list(d => d.rounds)}</div><div class="found"><h3>Happens once</h3>${list(d => !d.rounds)}</div><p class="empty" id="nofind" role="status" hidden>No card matches. Try another word.</p><p class="sub">For cards that remove track, buildings or goods, use Edit on what you lost. If a broken line strands buildings or cities, set that up under Cut-off railroads on the Turn tab.</p>`];
    },
    cut: () => {
      const n = draft.major + draft.minor + Object.values(draft.take).reduce((a, b) => a + b, 0);
      const free = S.groups.map((g, i) => [g, i]).filter(([g]) => !g.cut);
      return ['Railroad cut off', `<p>Cut-off buildings can still run, but their goods stay beside them until you reconnect. You can't trade with cut-off cities.</p>
        <h3>How long?</h3><div class="pair" role="group" aria-label="How long">${[[3, '3 rounds'], [0, 'Until I reconnect it']].map(([v, t]) => `<button type="button" class="btn ${(draft.rounds || 0) === v ? 'on' : ''}" aria-pressed="${(draft.rounds || 0) === v}" data-a="cutlong:${v}">${t}</button>`).join('')}</div>
        <h3>What can't you reach?</h3><div class="card">${['major', 'minor'].map(k => row(`${cap(k)} cities`, `${E.reachable(S, k)} connected`, step(`cutcity:${k}`, draft[k], 0, E.reachable(S, k), `${k} cities cut off`))).join('')}${free.map(([g, i]) => row(`${E.TYPES[g.type].plural} ${dots(g.level)}`, `${g.count} connected${tags(g) ? `, ${tags(g)}` : ''}`, step(`cuttake:${i}`, draft.take[i] || 0, 0, g.count, `${E.TYPES[g.type].plural.toLowerCase()} cut off`))).join('')}</div>
        ${btn('cutdone', n ? 'Cut off' : 'Choose something above', 'go wide', !n)}`];
    },
    choose: id => [E.EVENTS[id].name, `<p>${E.EVENTS[id].pick === 'company' ? 'Which company?' : 'Which industry?'}</p><div class="card">${(E.EVENTS[id].pick === 'company' ? E.COMPANIES : E.TYPE_KEYS).map(p => `<button type="button" class="pick" data-a="play:${id}:${p}"><strong>${cap(pickName(p))}</strong></button>`).join('')}</div>`],
    menu: () => ['Game', `${S.log.length ? `<h3>Past turns</h3><div class="card">${S.log.map(l => `<div class="led"><span>Turn ${l.turn}</span><span><span class="${l.profit < 0 ? 'loss' : 'gain'}">${signed(l.profit)}</span>, ended with ${usd(l.cash)}</span></div>`).join('')}</div>` : '<p>Finished turns will be listed here.</p>'}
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
  function buyBar(f) {
    const c = E.compare(S, f);
    return `<small>Profit a turn</small><small>Cash left</small><b class="pt">${usd(c.now.profit)} → <span class="${c.gain < 0 ? 'loss' : 'gain'}">${usd(c.after.profit)}</span></b><b class="pt ${f.cash < 0 ? 'loss' : ''}">${usd(f.cash)}</b>`;
  }
  function render() {
    const focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.a : null;
    if (!S) { $('top').innerHTML = $('bar').innerHTML = ''; $('view').innerHTML = viewSetup(); return refocus(focus); }
    const f = E.forecast(S), bad = f.blocks.length;
    $('top').innerHTML = `<div class="id"><h1><b>Turn ${S.turn}</b> ${S.character === 'none' ? '' : E.CHARACTERS[S.character].name}</h1><button type="button" class="icon" data-a="undo" aria-label="Undo last change" ${undo.length ? '' : 'disabled'}>${icon('undo')}</button><button type="button" class="icon" data-a="open:menu" aria-label="Game menu">${icon('menu')}</button></div>
      <div class="cash"><button type="button" data-a="open:cash" aria-label="Cash ${usd(S.cash)}. Edit">${usd(S.cash)}</button><span>${S.cash >= 1000 ? 'You have $1 million' : `${usd(1000 - S.cash)} to $1 million`}</span></div>
      <div class="goal"><i style="width:${E.clamp(S.cash / 10, 0, 100)}%"></i></div>`;
    $('view').innerHTML = { turn: viewTurn, build: viewBuild, money: viewMoney, events: viewEvents }[tab](f);
    $('bar').innerHTML = `<div class="total"><button type="button" class="sum" data-a="open:ledger" aria-label="Profit ${usd(f.profit)}, cash after turn ${usd(f.cash)}. Show breakdown">${tab === 'build' ? buyBar(f) : `<small>Profit</small><small>Cash after</small><b class="${f.profit < 0 ? 'loss' : 'gain'}">${signed(f.profit)}</b><b class="${f.cash < 0 ? 'loss' : ''}">${usd(f.cash)}</b>`}</button>${bad ? btn('problem', 'Fix problem') : btn('end', 'End turn', 'go')}</div>
      <nav aria-label="Screens">${[['turn', 'Turn'], ['build', 'Buy'], ['money', 'Invest'], ['events', S.events.length ? `Events (${S.events.length})` : 'Events']].map(([k, n]) => `<button type="button" data-a="tab:${k}" ${tab === k ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</nav>`;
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
    d.classList.toggle('tall', sheet[0] === 'events');
    d.innerHTML = `<div class="sh"><h2 id="sheet-title">${c[0]}</h2><button type="button" class="icon" data-a="close" aria-label="Close">${icon('close')}</button></div><div class="sb">${c[1]}</div>`;
    if (!d.open) { d.showModal(); d.scrollTop = 0; } else d.scrollTop = top;
  }
  const open = (...a) => { sheet = a; render(); $('sheet').scrollTop = 0; };
  const close = () => { sheet = null; $('sheet').close(); };

  // ---- Actions -----------------------------------------------------------
  const int = n => { const v = Math.round(Number(n)); return Number.isFinite(v) ? v : 0; };
  const gkey = i => { const g = S.groups[i]; return { type: g.type, level: g.level, canada: g.canada, power: g.power, cut: g.cut }; };
  function dropLast(fn) { change(s => { const i = s.plan.builds.findLastIndex(fn); if (i >= 0) s.plan.builds.splice(i, 1); }); }
  function setInvest(ref, fn) {
    change(s => {
      const slot = E.bankSlots(s).find(b => b.ref === ref), i = +ref.slice(1);
      (slot.planned ? s.plan.builds[i] : s.banks[i]).invest = E.clamp(fn(slot.invest), 0, E.BANK.max[slot.level - 1]);
    });
  }
  const A = {
    ohio() { setupOhio = !setupOhio; render(); },
    start(k) { S = E.newGame(k, setupOhio); undo = []; lastTurn = null; tab = 'turn'; save(); render(); scrollTo(0, 0); },
    tab(t) { tab = t; render(); scrollTo(0, 0); },
    open, close,
    undo() { if (undo.length) { S = undo.pop(); save(); render(); } },
    bonus(r) { change(s => { s.plan.bonus = s.plan.bonus === r ? null : r; }); },
    buy(r, n) { change(s => { s.plan.extra[r] = Math.max(0, s.plan.extra[r] + +n); }); },
    coal(n) { change(s => { s.plan.earlyCoal = Math.max(0, s.plan.earlyCoal + +n); }); },
    city(k, n) { change(s => { s.cities[k] += +n; }); },
    where(i, v) { change(s => { const b = s.plan.builds[i]; b.canada = v === '1'; }); },
    tries(i, n) { change(s => { s.plan.builds[i].tries = Math.max(1, (s.plan.builds[i].tries || 1) + +n); }); },
    gaveup(i) { change(s => { s.plan.builds[i].gaveUp = !s.plan.builds[i].gaveUp; }); },
    run(i, n) { change(s => { s.groups[i].run += +n; }); },
    sell(r, n) { const f = E.forecast(S); change(s => { s.sell[r] = Math.max(0, f.sold[r] + +n); }); },
    sellall(r) { change(s => { s.sell[r] = s.sell[r] === 'all' ? 0 : 'all'; }); },
    ship(n) { change(s => { s.plan.shipments = Math.max(0, s.plan.shipments + +n); }); },
    psales(n) { const u = E.forecast(S).units; change(s => { s.plan.powerSales = E.clamp(Math.min(s.plan.powerSales, u) + +n, 0, u); }); },
    market(r, n) { change(s => { E.movePrice(s, r, +n); }); },
    upgrade(i) { change(s => { s.plan.builds.push({ kind: 'upgrade', ...gkey(i) }); }); },
    unupgrade(i) { const k = gkey(i); dropLast(b => b.kind === 'upgrade' && E.sameGroup(b, k)); },
    build(t) { change(s => { s.plan.builds.push({ kind: 'build', type: t }); }); },
    unbuild(t) { dropLast(b => b.kind === 'build' && b.type === t); },
    unplan(i) { change(s => { s.plan.builds.splice(+i, 1); }); },
    addfree(t) { change(s => { E.addBuildings(s, { type: t, level: 1 }, 1); }); toast(`${E.TYPES[t].name} added.`); close(); },
    track() { change(s => { s.plan.builds.push({ kind: 'track' }); }); },
    untrack() { dropLast(b => b.kind === 'track'); },
    tracks(n) { change(s => { s.tracks += +n; }); },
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
    newcut(rounds) { draft = { rounds: +rounds || null, major: 0, minor: 0, take: {} }; open('cut'); },
    cutlong(n) { draft.rounds = +n || null; render(); },
    cutcity(k, n) { draft[k] += +n; render(); },
    cuttake(i, n) { draft.take[i] = (draft.take[i] || 0) + +n; render(); },
    cutdone() {
      const d = draft;
      change(s => { E.cutOff(s, { ...d, take: Object.keys(d.take).map(i => [s.groups[i], d.take[i]]) }); });
      close(); tab = 'turn'; render(); toast('Line cut off.', btn('undo', 'Undo'));
    },
    cutrounds(id, n) { change(s => { s.cuts.find(c => c.id === +id).rounds += +n; }); },
    reconnect(id) { change(s => { E.reconnect(s, +id); }); toast('Line reconnected. Stuck goods are yours again.', btn('undo', 'Undo')); },
    play(id, pick) {
      if (id === 'derailing') return A.newcut(3);
      if (E.EVENTS[id].pick && !pick) return open('choose', id);
      change(s => { E.playEvent(s, id, pick); });
      close(); toast(`${E.EVENTS[id].name} applied.`, btn('undo', 'Undo'));
    },
    rounds(i, n) { change(s => { s.events[i].rounds += +n; }); },
    endevent(i) { change(s => { s.events.splice(+i, 1); }); },
    problem() {
      const at = E.forecast(S).blocks[0].step;
      if (sheet) close();
      tab = at === 'buy' ? 'build' : 'turn'; render();
      const n = document.querySelector('.note.bad');
      if (n) n.scrollIntoView({ block: 'center' }); else scrollTo(0, 0);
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
  document.addEventListener('click', e => {
    if (e.target === $('sheet')) return close();
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const [fn, ...args] = b.dataset.a.split(':');
    if (b.closest('#toast')) $('toast').innerHTML = '';
    A[fn](...args);
  });
  // Event card search: every typed word must appear in the card's name or text
  document.addEventListener('input', e => {
    if (e.target.id !== 'find') return;
    const words = e.target.value.toLowerCase().split(/\s+/).filter(Boolean);
    let any = false;
    document.querySelectorAll('.found').forEach(group => {
      let shown = false;
      group.querySelectorAll('.pick').forEach(p => { p.hidden = !words.every(w => p.dataset.find.includes(w)); shown = shown || !p.hidden; });
      group.hidden = !shown; any = any || shown;
    });
    $('nofind').hidden = any;
    $('sheet').scrollTop = 0;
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
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'find') e.target.blur(); if (e.key === 'Enter' && e.target.dataset.c) { e.preventDefault(); e.target.blur(); if (sheet) close(); } });
  $('sheet').addEventListener('close', () => { sheet = null; });

  load(); render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
