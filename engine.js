/* Enterprise rules engine. Pure functions, no DOM. Money is in thousands ($1,000 = 1). */
(function (root) {
  'use strict';

  const RES = ['wood', 'coal', 'iron', 'steel', 'crude', 'oil'];
  const SELLABLE = ['wood', 'coal', 'steel', 'oil'];
  const RES_NAME = { wood: 'Wood', coal: 'Coal', iron: 'Iron ore', steel: 'Steel', crude: 'Crude oil', oil: 'Refined oil' };

  // build / up: [normal, depression]. up[n] is the cost of leaving level n+1.
  const TYPES = {
    lumber: { name: 'Lumberyard', plural: 'Lumberyards', makes: 'wood', out: [2, 3, 5], store: [4, 5, 7], run: { cash: 1 },
      build: [{ cash: 3 }, { cash: 2 }],
      up: [[{ cash: 3 }, { cash: 3, steel: 1 }], [{ cash: 2 }, { cash: 2, steel: 1 }]], roll: 1 },
    coal: { name: 'Coal mine', plural: 'Coal mines', makes: 'coal', out: [2, 3, 5], store: [5, 7, 9], run: { cash: 2 },
      build: [{ cash: 2, wood: 1 }, { cash: 1, wood: 1 }],
      up: [[{ cash: 2, wood: 1 }, { cash: 4, steel: 1 }], [{ cash: 1, wood: 1 }, { cash: 2, steel: 1 }]], roll: 1 },
    iron: { name: 'Iron mine', plural: 'Iron mines', makes: 'iron', out: [2, 3, 5], store: [4, 6, 8], run: { cash: 1 },
      build: [{ cash: 4, wood: 2 }, { cash: 2, wood: 2 }],
      up: [[{ cash: 4, steel: 1 }, { cash: 5, steel: 2 }], [{ cash: 2, steel: 1 }, { cash: 3, steel: 2 }]], roll: 2 },
    steel: { name: 'Steel factory', plural: 'Steel factories', makes: 'steel', uses: 'iron', out: [4, 6, 10], store: [5, 7, 11], run: { cash: 2, coal: 2 },
      build: [{ cash: 6, wood: 2 }, { cash: 3, wood: 2 }],
      up: [[{ cash: 3, wood: 2, steel: 1 }, { cash: 4, wood: 2, steel: 1, oil: 1 }], [{ cash: 2, wood: 2, steel: 1 }, { cash: 3, wood: 2, steel: 1, oil: 1 }]] },
    field: { name: 'Oil field', plural: 'Oil fields', makes: 'crude', out: [2, 3, 5], store: [4, 6, 8], run: { cash: 1 },
      build: [{ cash: 4, wood: 2 }, { cash: 2, wood: 2 }],
      up: [[{ cash: 4, steel: 1 }, { cash: 5, steel: 2 }], [{ cash: 2, steel: 1 }, { cash: 3, steel: 2 }]], roll: 2 },
    refinery: { name: 'Oil refinery', plural: 'Oil refineries', makes: 'oil', uses: 'crude', out: [4, 6, 10], store: [5, 7, 11], run: { cash: 2, coal: 2 },
      build: [{ cash: 6, wood: 2 }, { cash: 3, wood: 2 }],
      up: [[{ cash: 3, wood: 2, steel: 1 }, { cash: 4, wood: 2, steel: 1, oil: 1 }], [{ cash: 2, wood: 2, steel: 1 }, { cash: 3, wood: 2, steel: 1, oil: 1 }]] },
  };
  const TYPE_KEYS = Object.keys(TYPES);

  const TRACK_COST = { cash: 1, wood: 1 };
  const START_PRICES = { wood: 1, coal: 1, steel: 2, oil: 3 };
  const DEPRESSION_PRICES = { wood: 2, coal: 2, steel: 1, oil: 1 };
  const MONOPOLY = { wood: 2, coal: 2, steel: 4, oil: 4 };
  const BANK = { build: 20, up: [40, 60], max: [20, 30, 40] };
  const COMPANIES = ['AC', 'DC', 'Ford'];
  const SHARE_PRICE = [5, 10, 15, 25, 35, 50, 65, 80];
  const DIVIDEND = [1, 2, 4, 6, 8, 10, 12, 14];

  const CHARACTERS = {
    morgan: { name: 'J.P. Morgan', perk: 'Bank returns never drop. Bank upgrades cost $10k less.', cash: 75, wood: 3, coal: 3, tracks: [6, 4], cap: [20, 10], banks: [2, 1] },
    vanderbilt: { name: 'Cornelius Vanderbilt', perk: 'Railroads are free to run and cannot be destroyed.', cash: 30, wood: 5, coal: 5, tracks: [15, 7], cap: [24, 12] },
    rockefeller: { name: 'John D. Rockefeller', perk: 'Refined oil sells for $2k more.', cash: 15, wood: 7, coal: 7, tracks: [6, 4], cap: [20, 10], bonus: { oil: 2 }, own: { field: [2, 1], refinery: [1, 1] } },
    carnegie: { name: 'Andrew Carnegie', perk: 'Steel sells for $2k more.', cash: 15, wood: 7, coal: 7, tracks: [6, 4], cap: [20, 10], bonus: { steel: 2 }, own: { iron: [2, 1], steel: [1, 1] } },
    weyerhaeuser: { name: 'Frederick Weyerhaeuser', perk: 'Wood sells for $2k more.', cash: 30, wood: 5, coal: 7, tracks: [7, 4], cap: [20, 10], bonus: { wood: 2 }, own: { lumber: [6, 3] } },
    carter: { name: 'George L. Carter', perk: 'Coal sells for $2k more. Coal mines cost $1k less to run.', cash: 30, wood: 7, coal: 5, tracks: [7, 4], cap: [20, 10], bonus: { coal: 2 }, own: { coal: [6, 3] } },
    none: { name: 'No character', perk: 'Start empty and enter what you have.', cash: 0, wood: 0, coal: 0, tracks: [0, 0], cap: [20, 10] },
  };

  const NATIONAL = { rail: 1, lumber: 2, coal: 2, iron: 3, steel: 3, field: 3, refinery: 3 };
  const all = n => ({ rail: n, lumber: n, coal: n, iron: n, steel: n, field: n, refinery: n });
  // strike: cancelled by Political Power. federal: skips buildings in Canada.
  const EVENTS = {
    strike: { name: 'Strike', rounds: 2, strike: true, pick: 'industry', text: 'One of your industries costs $1k more to run.' },
    generalRail: { name: 'General strike: railroads', rounds: 2, strike: true, cost: { rail: 1 }, text: 'Railroads cost $1k more.' },
    generalWood: { name: 'General strike: lumber and coal', rounds: 2, strike: true, cost: { lumber: 1, coal: 1 }, text: 'Lumberyards and coal mines cost $1k more.' },
    generalIron: { name: 'General strike: iron and steel', rounds: 2, strike: true, cost: { iron: 2, steel: 2 }, text: 'Iron mines and steel factories cost $2k more.' },
    generalOil: { name: 'General strike: oil', rounds: 2, strike: true, cost: { field: 2, refinery: 2 }, text: 'Oil fields and refineries cost $2k more.' },
    national: { name: 'National strike', rounds: 3, cost: NATIONAL, text: 'Railroads +$1k, lumber and coal +$2k, everything else +$3k.' },
    pinkertons: { name: 'The Pinkertons', rounds: 2, cost: all(-1), text: 'Everything costs $1k less to run, never below $1k.' },
    depression: { name: 'Depression', rounds: 4, cost: NATIONAL, text: 'Running costs rise, prices change, building is cheaper, shares fall to $5k. Roll for each bank: on 1-3 remove it, otherwise halve its deposit.' },
    war: { name: 'War', rounds: 2, text: 'Ends any Depression. Set each sell price to the top of its track; your old prices return afterwards.' },
    marketCrash: { name: 'Stock market crash', rounds: 3, text: 'All shares fall 5 steps. Banks return 1.25x.' },
    lochner: { name: 'Lochner v. New York', rounds: 3, federal: true, out: 1, text: 'Every building makes 1 more.' },
    fairLabor: { name: 'Fair Labor Standards Act', rounds: 3, federal: true, out: -1, cost: all(1), text: 'Every building makes 1 less and costs $1k more to run.' },
    pureFood: { name: 'Pure Food and Drug Act', rounds: 3, federal: true, cost: { field: 1 }, text: 'Oil fields cost $1k more to run. Building rolls cost $1k more and only a 1 succeeds.' },
    interstate: { name: 'Interstate Commerce Act', rounds: 3, text: 'Pay $1k for each shipment between states. Count them under Sell.' },
    // One-time cards
    crash: { name: 'Company crash', pick: 'company', text: 'One company falls 5 steps.' },
    invention: { name: 'Invention', pick: 'company', text: 'One company rises 3 steps.' },
    golden: { name: 'Golden age', text: 'All shares rise 3 steps.' },
    clayton: { name: 'Clayton Antitrust Act', text: 'All shares fall 2 steps.' },
    assembly: { name: 'Assembly line', text: 'Refined oil price rises 2 steps ($2k).' },
    skyscrapers: { name: 'Skyscrapers', text: 'Steel price rises 2 steps ($2k).' },
    kern: { name: 'Kern-McGillicuddy Act', text: 'Pay $3k for each iron mine, oil field, factory and refinery outside Canada.' },
  };

  const clone = o => JSON.parse(JSON.stringify(o));
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);

  function newGame(character, ohio) {
    const c = CHARACTERS[character], o = ohio ? 1 : 0;
    const s = {
      v: 1, character, ohio: !!ohio, turn: 1, cash: c.cash,
      res: { wood: c.wood, coal: c.coal, iron: 0, steel: 0, crude: 0, oil: 0 },
      groups: [], lines: c.tracks[o] ? [{ tracks: c.tracks[o], use: true }] : [],
      banks: [], stocks: {}, prices: { ...START_PRICES }, events: [],
      monopoly: { wood: false, coal: false, steel: false, oil: false }, power: false,
      settings: { sameTurnOre: false, sharesMovePrice: true },
      plan: emptyPlan(), sell: { wood: 0, coal: 0, steel: 'all', oil: 'all' }, log: [],
    };
    COMPANIES.forEach(k => { s.stocks[k] = { shares: 0, step: 0 }; });
    for (const t in c.own || {}) addBuildings(s, { type: t, level: 1 }, c.own[t][o]);
    for (let i = 0; i < (c.banks ? c.banks[o] : 0); i++) s.banks.push({ level: 1, deposit: 0, invest: 0 });
    return s;
  }
  function emptyPlan() {
    return { bonus: null, buy: { wood: 0, coal: 0, steel: 0, oil: 0 }, builds: [], rolls: { lumber: 0, coal: 0, iron: 0, field: 0 }, trades: { AC: 0, DC: 0, Ford: 0 }, shipments: 0, powerSales: 0 };
  }

  const sameGroup = (a, b) => a.type === b.type && a.level === b.level && !!a.canada === !!b.canada && !!a.power === !!b.power;
  const findGroup = (s, k) => s.groups.find(g => sameGroup(g, k));
  function addBuildings(s, k, n) {
    if (n <= 0) return;
    const g = findGroup(s, k);
    if (g) { g.count += n; g.run += n; }
    else s.groups.push({ type: k.type, level: k.level, canada: !!k.canada, power: !!k.power, count: n, run: n });
    s.groups.sort((a, b) => TYPE_KEYS.indexOf(a.type) - TYPE_KEYS.indexOf(b.type) || a.level - b.level || a.canada - b.canada || a.power - b.power);
  }
  function removeBuilding(s, k) {
    const g = findGroup(s, k);
    if (!g) return false;
    g.count--; g.run = Math.min(g.run, g.count);
    if (!g.count) s.groups.splice(s.groups.indexOf(g), 1);
    return true;
  }
  /** Take one building out of a group and put it back with changed traits. */
  function moveBuilding(s, k, changes) {
    if (removeBuilding(s, k)) addBuildings(s, { ...k, ...changes }, 1);
  }

  const active = (s, id) => s.events.find(e => e.id === id);
  const depressed = s => (active(s, 'depression') ? 1 : 0);

  /** Cash cost of running one building, or one 3-track section of railroad. */
  function runCash(s, type, g) {
    if (type === 'rail' && s.character === 'vanderbilt') return 0;
    g = g || {};
    let up = type === 'rail' ? 1 : TYPES[type].run.cash, down = 0;
    for (const e of s.events) {
      const d = EVENTS[e.id];
      if (d.strike && s.power) continue;
      if (d.federal && g.canada) continue;
      const n = d.pick === 'industry' ? (e.pick === type ? 1 : 0) : (d.cost && d.cost[type]) || 0;
      if (n > 0) up += n; else down += n;
    }
    if (type === 'coal' && s.character === 'carter') down -= 1;
    if (s.power && g.power) down -= 1;
    return Math.max(1, up + down);
  }
  function outputOf(s, type, level, g) {
    let n = TYPES[type].out[level - 1];
    for (const e of s.events) {
      const d = EVENTS[e.id];
      if (d.out && !(d.federal && g && g.canada)) n += d.out;
    }
    return Math.max(0, n);
  }
  const sections = tracks => Math.ceil(tracks / 3);
  function lineCost(s, tracks) {
    const n = sections(tracks);
    return { cash: n * runCash(s, 'rail'), coal: s.character === 'vanderbilt' ? 0 : n };
  }

  /** The price set currently in force. Depression and War carry their own. */
  function priceSet(s) {
    const e = s.events.find(x => x.prices);
    return e ? e.prices : s.prices;
  }
  function sellPrice(s, r) {
    const c = CHARACTERS[s.character];
    return priceSet(s)[r] + ((c.bonus && c.bonus[r]) || 0) + (s.monopoly[r] ? MONOPOLY[r] : 0);
  }
  const buyPrice = (s, r) => priceSet(s)[r] + 1;

  const buildCost = (s, type) => type === 'track' ? { ...TRACK_COST } : type === 'bank' ? { cash: BANK.build } : { ...TYPES[type].build[depressed(s)] };
  const upgradeCost = (s, type, level) => {
    if (level >= 3) return null;
    if (type === 'bank') return { cash: BANK.up[level - 1] - (s.character === 'morgan' ? 10 : 0) };
    return { ...TYPES[type].up[depressed(s)][level - 1] };
  };
  const rollCost = (s, type) => TYPES[type].roll + (active(s, 'pureFood') ? 1 : 0);
  function itemCost(s, b) {
    if (b.kind === 'upgrade') return upgradeCost(s, b.type, b.level);
    if (b.kind === 'bankup') return upgradeCost(s, 'bank', s.banks[b.i].level);
    return buildCost(s, b.kind === 'build' ? b.type : b.kind);
  }

  function bankPercent(s, level) {
    if (s.character === 'morgan') return 150;
    if (active(s, 'depression')) return [120, 140, 160][level - 1];
    if (active(s, 'marketCrash')) return 125;
    return 150;
  }
  const bankPayout = (s, b) => Math.ceil(b.deposit * bankPercent(s, b.level) / 100);

  const maxStep = s => (s.ohio ? 3 : 7);
  const maxShares = s => (s.ohio ? 4 : 8);
  const trackCap = s => CHARACTERS[s.character].cap[s.ohio ? 1 : 0];
  const trackCount = s => sum(s.lines, l => l.tracks);
  /** Cash gained (positive) or spent (negative) by trading n shares. */
  function tradeCash(s, step, n) {
    let t = 0;
    for (let i = 0; i < Math.abs(n); i++) {
      const at = s.settings.sharesMovePrice ? clamp(step + Math.sign(n) * i, 0, maxStep(s)) : step;
      t += SHARE_PRICE[at];
    }
    return n > 0 ? -t : t;
  }

  /** Walk the plan in rulebook order and report the result plus anything that can't be paid. */
  function forecast(s) {
    const p = s.plan, blocks = [], warnings = [];
    let cash = s.cash;
    const res = { ...s.res };

    // 1. Dividends, bank payouts, free resource, purchases
    const dividends = sum(COMPANIES, k => s.stocks[k].shares * DIVIDEND[s.stocks[k].step]);
    const payout = sum(s.banks, b => bankPayout(s, b));
    const deposits = sum(s.banks, b => b.deposit);
    cash += dividends + payout;
    if (p.bonus) res[p.bonus]++;
    const buyCost = sum(SELLABLE, r => p.buy[r] * buyPrice(s, r));
    SELLABLE.forEach(r => { res[r] += p.buy[r]; });
    if (buyCost > cash) blocks.push({ step: 'start', text: `You are $${buyCost - cash}k short for the resources you're buying` });
    cash -= buyCost;

    // 2. Production: everything is paid before any output arrives
    let runCost = 0, coalUse = 0, railCost = 0, railCoal = 0;
    const made = { wood: 0, coal: 0, iron: 0, steel: 0, crude: 0, oil: 0 }, used = { iron: 0, crude: 0 };
    const capacity = { steel: 0, oil: 0 };
    for (const g of s.groups) {
      const T = TYPES[g.type];
      runCost += g.run * runCash(s, g.type, g);
      coalUse += g.run * (T.run.coal || 0);
      const n = g.run * outputOf(s, g.type, g.level, g);
      if (T.uses) capacity[T.makes] += n; else made[T.makes] += n;
    }
    for (const l of s.lines) if (l.use) {
      const c = lineCost(s, l.tracks);
      railCost += c.cash; railCoal += c.coal;
    }
    const prodCash = runCost + railCost, prodCoal = coalUse + railCoal;
    if (prodCash > Math.max(0, cash)) blocks.push({ step: 'produce', text: `You are $${prodCash - Math.max(0, cash)}k short to run all of this` });
    if (prodCoal > res.coal) blocks.push({ step: 'produce', text: `You need ${prodCoal - res.coal} more coal. Coal mined this turn arrives too late` });
    for (const [prod, raw] of [['steel', 'iron'], ['oil', 'crude']]) {
      const have = res[raw] + (s.settings.sameTurnOre ? made[raw] : 0);
      used[raw] = Math.min(capacity[prod], have);
      made[prod] = used[raw];
      if (capacity[prod] > have) warnings.push({ step: 'produce', text: `Only ${have} ${RES_NAME[raw].toLowerCase()} for ${capacity[prod]} ${RES_NAME[prod].toLowerCase()} of capacity` });
    }
    cash -= prodCash;
    res.coal -= prodCoal;
    RES.forEach(r => { res[r] += made[r] - (used[r] || 0); });

    // 3. Build and upgrade
    const beforeBuild = { cash, res: { ...res } };
    const buildTotal = { cash: 0, wood: 0, steel: 0, oil: 0 };
    p.builds.forEach(b => { const c = itemCost(s, b); for (const k in c) buildTotal[k] += c[k]; });
    const rollTotal = sum(Object.keys(p.rolls), t => p.rolls[t] * rollCost(s, t));
    buildTotal.cash += rollTotal;
    if (buildTotal.cash > Math.max(0, cash)) blocks.push({ step: 'build', text: `You are $${buildTotal.cash - Math.max(0, cash)}k short to build. Sales come after building` });
    ['wood', 'steel', 'oil'].forEach(r => {
      if (buildTotal[r] > res[r]) blocks.push({ step: 'build', text: `You need ${buildTotal[r] - Math.max(0, res[r])} more ${RES_NAME[r].toLowerCase()} to build` });
      res[r] -= buildTotal[r];
    });
    cash -= buildTotal.cash;
    const afterBuild = { cash, res: { ...res } };

    // 4. Sell
    const sold = {}, soldValue = {};
    SELLABLE.forEach(r => {
      const have = Math.max(0, res[r]);
      sold[r] = s.sell[r] === 'all' ? have : Math.min(s.sell[r], have);
      soldValue[r] = sold[r] * sellPrice(s, r);
      res[r] -= sold[r];
    });
    const units = sum(SELLABLE, r => sold[r]);
    const powerBonus = s.power ? Math.min(p.powerSales, units) : 0;
    const shipping = active(s, 'interstate') ? p.shipments : 0;
    const sales = sum(SELLABLE, r => soldValue[r]) + powerBonus;
    cash += sales - shipping;

    // 5. Bank deposits, then shares
    const slots = bankSlots(s);
    const invest = sum(slots, b => b.invest);
    if (invest > Math.max(0, cash)) blocks.push({ step: 'invest', text: `You are $${invest - Math.max(0, cash)}k short for your bank deposits` });
    cash -= invest;
    const tradeNet = sum(COMPANIES, k => tradeCash(s, s.stocks[k].step, p.trades[k]));
    if (tradeNet < 0 && cash + tradeNet < 0) blocks.push({ step: 'invest', text: `You are $${-(cash + tradeNet)}k short for those shares` });
    cash += tradeNet;
    if (cash < 0 && !blocks.length) blocks.push({ step: 'invest', text: `Your cash ends $${-cash}k below zero` });

    // Storage applies to goods kept beside buildings
    const cap = {};
    for (const g of s.groups) { const T = TYPES[g.type]; cap[T.makes] = (cap[T.makes] || 0) + T.store[g.level - 1] * g.count; }
    for (const b of p.builds) {
      if (b.kind === 'build') cap[TYPES[b.type].makes] = (cap[TYPES[b.type].makes] || 0) + TYPES[b.type].store[0];
      if (b.kind === 'upgrade') { const T = TYPES[b.type]; cap[T.makes] += T.store[b.level] - T.store[b.level - 1]; }
    }
    ['iron', 'steel', 'crude', 'oil'].forEach(r => {
      if (cap[r] && res[r] > cap[r]) warnings.push({ step: 'sell', text: `${res[r]} ${RES_NAME[r].toLowerCase()} left over, but you can store ${cap[r]}` });
    });

    const bankGain = payout - deposits;
    const profit = dividends + bankGain + sales - shipping - prodCash - buyCost;
    return { blocks, warnings, dividends, payout, deposits, bankGain, buyCost, runCost, railCost, coalUse, railCoal, made, used, capacity,
      beforeBuild, afterBuild, buildTotal, rollTotal, sold, soldValue, sales, powerBonus, shipping, invest, tradeNet, cap, units,
      profit, cash, res };
  }

  /** Existing and planned banks as they'll stand when deposits are made. */
  function bankSlots(s) {
    const out = s.banks.map((b, i) => {
      const level = b.level + (s.plan.builds.some(x => x.kind === 'bankup' && x.i === i) ? 1 : 0);
      return { ref: 'b' + i, level, invest: Math.min(b.invest, BANK.max[level - 1]) };
    });
    s.plan.builds.forEach((b, i) => { if (b.kind === 'bank') out.push({ ref: 'p' + i, level: 1, invest: Math.min(b.invest || 0, BANK.max[0]), planned: true }); });
    return out;
  }

  /** Apply the whole plan. Returns a new state; throws if the plan can't be paid. */
  function endTurn(state) {
    const s = clone(state), f = forecast(s), p = s.plan;
    if (f.blocks.length) throw new Error(f.blocks[0].text);
    const slots = bankSlots(s);
    s.cash = f.cash; s.res = f.res;
    s.banks = slots.map(b => ({ level: b.level, deposit: b.invest, invest: b.invest }));
    const newLine = p.builds.filter(b => b.kind === 'track' && b.line === 'new').length;
    p.builds.forEach(b => {
      if (b.kind === 'upgrade' && removeBuilding(s, b)) addBuildings(s, { ...b, level: b.level + 1 }, 1);
      if (b.kind === 'build') addBuildings(s, { type: b.type, level: 1 }, 1);
      if (b.kind === 'track' && b.line !== 'new') s.lines[b.line].tracks++;
    });
    if (newLine) s.lines.push({ tracks: newLine, use: true });
    COMPANIES.forEach(k => {
      const st = s.stocks[k], n = p.trades[k];
      st.shares += n;
      if (s.settings.sharesMovePrice) st.step = clamp(st.step + n, 0, maxStep(s));
    });
    s.events.forEach(e => { e.rounds--; });
    s.events = s.events.filter(e => e.rounds > 0);
    s.log.unshift({ turn: s.turn, profit: f.profit, cash: f.cash });
    s.turn++;
    s.plan = emptyPlan();
    return s;
  }

  function shiftShares(s, keys, n) { keys.forEach(k => { s.stocks[k].step = clamp(s.stocks[k].step + n, 0, maxStep(s)); }); }
  const kernFine = s => 3 * sum(s.groups.filter(g => !g.canada && !['lumber', 'coal'].includes(g.type)), g => g.count);

  function playEvent(s, id, pick) {
    const d = EVENTS[id];
    if (id === 'crash') shiftShares(s, [pick], -5);
    if (id === 'invention') shiftShares(s, [pick], 3);
    if (id === 'golden') shiftShares(s, COMPANIES, 3);
    if (id === 'clayton') shiftShares(s, COMPANIES, -2);
    if (id === 'marketCrash') shiftShares(s, COMPANIES, -5);
    if (id === 'assembly') priceSet(s).oil += 2;
    if (id === 'skyscrapers') priceSet(s).steel += 2;
    if (id === 'kern') s.cash -= kernFine(s);
    if (!d.rounds) return;
    const e = { id, rounds: d.rounds };
    if (pick) e.pick = pick;
    if (id === 'depression') { shiftShares(s, COMPANIES, -8); s.events = s.events.filter(x => x.id !== 'war'); e.prices = { ...DEPRESSION_PRICES }; }
    if (id === 'war') { s.events = s.events.filter(x => x.id !== 'depression'); e.prices = { ...s.prices }; }
    // A repeat of a card that carries prices restarts it; other cards stack.
    if (e.prices) s.events = s.events.filter(x => x.id !== id);
    s.events.push(e);
  }

  /** Drop anything in the plan that no longer fits the state. */
  function normalize(s) {
    const p = s.plan, left = new Map();
    s.groups = s.groups.filter(g => g.count > 0);
    s.groups.forEach(g => { g.run = clamp(g.run, 0, g.count); left.set(g, g.count); });
    s.lines = s.lines.filter(l => l.tracks > 0);
    let room = trackCap(s) - trackCount(s);
    p.builds = p.builds.filter(b => {
      if (b.kind === 'upgrade') { const g = findGroup(s, b), n = g ? left.get(g) : 0; if (n < 1 || b.level > 2) return false; left.set(g, n - 1); }
      if (b.kind === 'bankup' && (!s.banks[b.i] || s.banks[b.i].level > 2)) return false;
      if (b.kind === 'track') { if (room < 1 || (b.line !== 'new' && !s.lines[b.line])) return false; room--; }
      return true;
    });
    COMPANIES.forEach(k => {
      const st = s.stocks[k];
      st.shares = clamp(st.shares, 0, maxShares(s)); st.step = clamp(st.step, 0, maxStep(s));
      p.trades[k] = clamp(p.trades[k], -st.shares, maxShares(s) - st.shares);
    });
    return s;
  }

  const api = { RES, SELLABLE, RES_NAME, TYPES, TYPE_KEYS, BANK, COMPANIES, SHARE_PRICE, DIVIDEND, CHARACTERS, EVENTS, MONOPOLY,
    clone, clamp, newGame, emptyPlan, sameGroup, findGroup, addBuildings, removeBuilding, moveBuilding, active, runCash, outputOf,
    sections, lineCost, priceSet, sellPrice, buyPrice, buildCost, upgradeCost, rollCost, itemCost, bankPercent, bankPayout, bankSlots,
    maxStep, maxShares, trackCap, trackCount, tradeCash, forecast, endTurn, playEvent, kernFine, normalize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
