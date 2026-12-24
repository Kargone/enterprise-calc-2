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
  // Sell price tracks move in $1k steps. The bottom is both the start price and the Depression price.
  const PRICE_TRACK = { wood: [3, 6], coal: [3, 6], steel: [4, 11], oil: [4, 11] };
  const priceEnd = i => Object.fromEntries(SELLABLE.map(r => [r, PRICE_TRACK[r][i]]));
  const MONOPOLY = { wood: 2, coal: 2, steel: 4, oil: 4 };
  const BANK = { build: 20, up: [40, 60], max: [20, 30, 40], percent: 125 };
  const COMPANIES = ['AC', 'DC', 'Ford'];
  const SHARE_PRICE = [5, 10, 15, 25, 35, 50, 65, 80];
  const DIVIDEND = [1, 2, 4, 6, 8, 10, 12, 14];

  const CHARACTERS = {
    morgan: { name: 'J.P. Morgan', perk: 'Bank upgrades cost $10k less.', cash: 75, wood: 3, coal: 3, tracks: [6, 4], cap: [20, 10], banks: [2, 1] },
    vanderbilt: { name: 'Cornelius Vanderbilt', perk: 'Railroads cannot be destroyed, even by a trade ban. Can build 24 tracks.', cash: 30, wood: 5, coal: 5, tracks: [15, 7], cap: [24, 12] },
    rockefeller: { name: 'John D. Rockefeller', perk: 'Refined oil sells for $2k more.', cash: 15, wood: 3, coal: 3, tracks: [6, 4], cap: [20, 10], bonus: { oil: 2 }, own: { field: [2, 1], refinery: [1, 1] } },
    carnegie: { name: 'Andrew Carnegie', perk: 'Steel sells for $2k more.', cash: 15, wood: 3, coal: 3, tracks: [6, 4], cap: [20, 10], bonus: { steel: 2 }, own: { iron: [2, 1], steel: [1, 1] } },
    weyerhaeuser: { name: 'Frederick Weyerhaeuser', perk: 'Wood sells for $1k more. Minor cities buy up to 8 from you.', cash: 30, wood: 5, coal: 7, tracks: [7, 4], cap: [20, 10], bonus: { wood: 1 }, own: { lumber: [4, 2] } },
    carter: { name: 'George L. Carter', perk: 'Coal sells for $1k more. Coal mines cost $1k less to run. Minor cities buy up to 8 from you.', cash: 30, wood: 7, coal: 5, tracks: [7, 4], cap: [20, 10], bonus: { coal: 1 }, own: { coal: [4, 2] } },
    none: { name: 'No character', perk: 'Start empty and enter what you have.', cash: 0, wood: 0, coal: 0, tracks: [0, 0], cap: [20, 10] },
  };

  const NATIONAL = { lumber: 2, coal: 2, iron: 3, steel: 3, field: 3, refinery: 3 };
  const all = n => ({ lumber: n, coal: n, iron: n, steel: n, field: n, refinery: n });
  // strike: cancelled by Political Power. federal: skips buildings in Canada.
  const EVENTS = {
    strike: { name: 'Strike', rounds: 2, strike: true, pick: 'industry', text: 'One of your industries costs $1k more to run.' },
    generalWood: { name: 'General strike: lumber and coal', rounds: 2, strike: true, cost: { lumber: 1, coal: 1 }, text: 'Lumberyards and coal mines cost $1k more.' },
    generalIron: { name: 'General strike: iron and steel', rounds: 2, strike: true, cost: { iron: 2, steel: 2 }, text: 'Iron mines and steel factories cost $2k more.' },
    generalOil: { name: 'General strike: oil', rounds: 2, strike: true, cost: { field: 2, refinery: 2 }, text: 'Oil fields and refineries cost $2k more.' },
    national: { name: 'National strike', rounds: 3, cost: NATIONAL, text: 'Lumberyards and coal mines cost $2k more, everything else $3k more.' },
    pinkertons: { name: 'The Pinkertons', rounds: 2, cost: all(-1), text: 'Everything costs $1k less to run, never below $1k.' },
    depression: { name: 'Depression', rounds: 4, cost: NATIONAL, text: 'Running costs rise, sell prices drop to the bottom, building is cheaper, shares fall to $5k. Roll for each bank: on 1-3 remove it, otherwise halve its deposit.' },
    war: { name: 'War', rounds: 2, text: 'Ends any Depression. Every sell price goes to its maximum, then returns afterwards.' },
    lochner: { name: 'Lochner v. New York', rounds: 3, federal: true, out: 1, text: 'Every building makes 1 more.' },
    fairLabor: { name: 'Fair Labor Standards Act', rounds: 3, federal: true, out: -1, cost: all(1), text: 'Every building makes 1 less and costs $1k more to run.' },
    pureFood: { name: 'Pure Food and Drug Act', rounds: 3, federal: true, cost: { field: 1 }, text: 'Oil fields cost $1k more to run. Building rolls cost $1k more and only a 1 succeeds.' },
    derailing: { name: 'Derailing', rounds: 3, text: 'One of your railroad lines is blocked. Choose what it cuts off.' },
    interstate: { name: 'Interstate Commerce Act', rounds: 3, text: 'Pay $1k for each shipment between states. Count them under Sell.' },
    // One-time cards
    marketCrash: { name: 'Stock market crash', text: 'All shares fall 5 steps.' },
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
      v: 5, character, ohio: !!ohio, turn: 1, cash: c.cash,
      res: { wood: c.wood, coal: c.coal, iron: 0, steel: 0, crude: 0, oil: 0 },
      groups: [], tracks: c.tracks[o],
      banks: [], stocks: {}, prices: priceEnd(0), events: [],
      monopoly: { wood: false, coal: false, steel: false, oil: false }, power: false,
      cities: { major: 0, minor: 0 }, cuts: [],
      plan: emptyPlan(), sell: { wood: 0, coal: 0, steel: 'all', oil: 'all' }, log: [],
    };
    COMPANIES.forEach(k => { s.stocks[k] = { shares: 0, step: 0 }; });
    for (const t in c.own || {}) addBuildings(s, { type: t, level: 1 }, c.own[t][o]);
    for (let i = 0; i < (c.banks ? c.banks[o] : 0); i++) s.banks.push({ level: 1, deposit: 0, invest: 0 });
    return s;
  }
  function emptyPlan() {
    return { bonus: null, earlyCoal: 0, extra: { wood: 0, coal: 0, steel: 0, oil: 0 }, builds: [], trades: { AC: 0, DC: 0, Ford: 0 }, shipments: 0, powerSales: 0 };
  }

  const sameGroup = (a, b) => a.type === b.type && a.level === b.level && !!a.canada === !!b.canada && !!a.power === !!b.power && (a.cut || 0) === (b.cut || 0);
  const findGroup = (s, k) => s.groups.find(g => sameGroup(g, k));
  // Lumberyards, mines and oil fields need a die roll. Factories, refineries and banks go in a city, and never in Canada.
  const needsRoll = type => !!TYPES[type].roll;
  function addBuildings(s, k, n) {
    if (n <= 0) return;
    k = { ...k, canada: !!k.canada && needsRoll(k.type) };
    const g = findGroup(s, k);
    if (g) { g.count += n; g.run += n; }
    else s.groups.push({ type: k.type, level: k.level, canada: k.canada, power: !!k.power, cut: k.cut || 0, count: n, run: n });
    s.groups.sort((a, b) => TYPE_KEYS.indexOf(a.type) - TYPE_KEYS.indexOf(b.type) || a.level - b.level || a.canada - b.canada || a.power - b.power || a.cut - b.cut);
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

  // ---- Cut-off railroads: stranded buildings carry the cut's id, and the cut holds their goods
  /** Cut off cities and buildings. take is a list of [group, count]; rounds null lasts until reconnected. */
  function cutOff(s, { rounds, major, minor, take }) {
    const id = 1 + Math.max(0, ...s.cuts.map(c => c.id));
    s.cuts.push({ id, rounds, major, minor, goods: Object.fromEntries(RES.map(r => [r, 0])) });
    take.forEach(([g, n]) => {
      const k = { type: g.type, level: g.level, canada: g.canada, power: g.power };
      for (let i = 0; i < n; i++) moveBuilding(s, k, { cut: id });
    });
  }
  function reconnect(s, id) {
    const c = s.cuts.find(x => x.id === id);
    s.cuts = s.cuts.filter(x => x !== c);
    RES.forEach(r => { s.res[r] += c.goods[r]; });
    const back = s.groups.filter(g => g.cut === id);
    s.groups = s.groups.filter(g => g.cut !== id);
    back.forEach(g => addBuildings(s, { ...g, cut: 0 }, g.count));
    s.plan.builds.forEach(b => { if (b.cut === id) b.cut = 0; });
  }
  /** What a cut can store of each resource. */
  function cutStorage(s, id) {
    const out = {};
    s.groups.filter(g => g.cut === id).forEach(g => { const T = TYPES[g.type]; out[T.makes] = (out[T.makes] || 0) + T.store[g.level - 1] * g.count; });
    return out;
  }

  const active = (s, id) => s.events.find(e => e.id === id);
  const depressed = s => (active(s, 'depression') ? 1 : 0);

  /** Cash cost of running one building. */
  function runCash(s, type, g) {
    g = g || {};
    let up = TYPES[type].run.cash, down = 0;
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
  /** The price set currently in force. Depression and War carry their own. */
  function priceSet(s) {
    const e = s.events.find(x => x.prices);
    return e ? e.prices : s.prices;
  }
  /** Move the price in force by n steps, staying on its track. */
  function movePrice(s, r, n) {
    const p = priceSet(s);
    p[r] = clamp(p[r] + n, ...PRICE_TRACK[r]);
  }
  function sellPrice(s, r) {
    const c = CHARACTERS[s.character];
    return priceSet(s)[r] + ((c.bonus && c.bonus[r]) || 0) + (s.monopoly[r] ? MONOPOLY[r] : 0);
  }
  /** Cities sell at the market price, before any bonus of yours. */
  const buyPrice = (s, r) => priceSet(s)[r];

  const buildCost = (s, type) => type === 'track' ? { ...TRACK_COST } : type === 'bank' ? { cash: BANK.build } : { ...TYPES[type].build[depressed(s)] };
  const upgradeCost = (s, type, level) => {
    if (level >= 3) return null;
    if (type === 'bank') return { cash: BANK.up[level - 1] - (s.character === 'morgan' ? 10 : 0) };
    return { ...TYPES[type].up[depressed(s)][level - 1] };
  };
  // Pure Food skips Canada
  const rollCost = (s, type, canada) => TYPES[type].roll + (active(s, 'pureFood') && !canada ? 1 : 0);
  /** Highest die roll that succeeds. */
  const rollNeeded = (s, type, canada) => (active(s, 'pureFood') && !canada ? 1 : TYPES[type].roll === 1 ? 3 : 2);
  const itemRolls = (s, b) => (b.kind === 'build' && needsRoll(b.type) ? (b.tries || 1) * rollCost(s, b.type, b.canada) : 0);
  /** Price of a planned item, without its dice rolls. */
  function itemCost(s, b) {
    if (b.gaveUp) return {};
    if (b.kind === 'upgrade') return upgradeCost(s, b.type, b.level);
    if (b.kind === 'bankup') return upgradeCost(s, 'bank', s.banks[b.i].level);
    return buildCost(s, b.kind === 'build' ? b.type : b.kind);
  }

  const bankReturn = n => Math.ceil(n * BANK.percent / 100);
  const bankPayout = b => bankReturn(b.deposit);

  // What the cities you can reach trade in one turn
  const reachable = (s, k) => Math.max(0, s.cities[k] - sum(s.cuts, c => c[k]));
  const cityCount = (s, r) => reachable(s, r === 'steel' || r === 'oil' ? 'major' : 'minor');
  const minorBuys = s => (s.character === 'weyerhaeuser' || s.character === 'carter' ? 8 : 3);
  const sellLimit = (s, r) => cityCount(s, r) * (r === 'steel' || r === 'oil' ? 10 : minorBuys(s));
  const buyLimit = (s, r) => cityCount(s, r) * (r === 'steel' || r === 'oil' ? 5 : 3);

  const maxStep = s => (s.ohio ? 3 : 7);
  const maxShares = s => (s.ohio ? 4 : 8);
  const trackCap = s => CHARACTERS[s.character].cap[s.ohio ? 1 : 0];
  /** Cash gained (positive) or spent (negative) by trading n shares. */
  function tradeCash(s, step, n) {
    let t = 0;
    for (let i = 0; i < Math.abs(n); i++) {
      t += SHARE_PRICE[clamp(step + Math.sign(n) * i, 0, maxStep(s))];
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
    const payout = sum(s.banks, bankPayout);
    const deposits = sum(s.banks, b => b.deposit);
    cash += dividends + payout;
    if (p.bonus) res[p.bonus]++;
    const coalCost = p.earlyCoal * buyPrice(s, 'coal');
    res.coal += p.earlyCoal;
    if (coalCost > cash) blocks.push({ step: 'start', text: `You are $${coalCost - cash}k short for the coal you're buying` });
    cash -= coalCost;

    // 2. Production: everything is paid before any output arrives
    let runCost = 0, coalUse = 0;
    const made = { wood: 0, coal: 0, iron: 0, steel: 0, crude: 0, oil: 0 }, used = { iron: 0, crude: 0 };
    const capacity = { steel: 0, oil: 0 }, stuck = {};
    s.cuts.forEach(c => { stuck[c.id] = { ...c.goods }; });
    for (const g of s.groups) {
      const T = TYPES[g.type];
      if (g.cut) {
        // Stranded: goods pile up beside the building, up to its storage
        if (!g.run || T.uses) continue;
        runCost += g.run * runCash(s, g.type, g);
        const pile = stuck[g.cut], n = g.run * outputOf(s, g.type, g.level, g), fits = Math.min(n, Math.max(0, cutStorage(s, g.cut)[T.makes] - pile[T.makes]));
        pile[T.makes] += fits;
        if (fits < n) warnings.push({ step: 'produce', text: `Cut-off ${T.plural.toLowerCase()} have room for only ${fits} of ${n} ${RES_NAME[T.makes].toLowerCase()}. You can run fewer` });
        continue;
      }
      runCost += g.run * runCash(s, g.type, g);
      coalUse += g.run * (T.run.coal || 0);
      const n = g.run * outputOf(s, g.type, g.level, g);
      if (T.uses) capacity[T.makes] += n; else made[T.makes] += n;
    }
    if (runCost > Math.max(0, cash)) blocks.push({ step: 'produce', text: `You are $${runCost - Math.max(0, cash)}k short to run all of this` });
    if (coalUse > res.coal) blocks.push({ step: 'produce', text: `You need ${coalUse - res.coal} more coal. Coal mined this turn arrives too late` });
    for (const [prod, raw] of [['steel', 'iron'], ['oil', 'crude']]) {
      const have = res[raw] + made[raw];
      used[raw] = Math.min(capacity[prod], have);
      made[prod] = used[raw];
      if (capacity[prod] > have) warnings.push({ step: 'produce', text: `Only ${have} ${RES_NAME[raw].toLowerCase()} for ${capacity[prod]} ${RES_NAME[prod].toLowerCase()} of capacity` });
    }
    cash -= runCost;
    res.coal -= coalUse;
    RES.forEach(r => { res[r] += made[r] - (used[r] || 0); });

    // 3. Sell. "All" holds back what the planned buildings need
    const need = { cash: 0, wood: 0, steel: 0, oil: 0 };
    p.builds.forEach(b => { const c = itemCost(s, b); for (const k in c) need[k] += c[k]; });
    const have = { ...res }, sold = {}, soldValue = {}, kept = {};
    SELLABLE.forEach(r => {
      const limit = sellLimit(s, r);
      kept[r] = s.sell[r] === 'all' ? Math.min(have[r], need[r] || 0) : 0;
      sold[r] = Math.max(0, Math.min(limit, s.sell[r] === 'all' ? have[r] - kept[r] : Math.min(s.sell[r], have[r])));
      soldValue[r] = sold[r] * sellPrice(s, r);
      res[r] -= sold[r];
    });
    const units = sum(SELLABLE, r => sold[r]);
    const powerBonus = s.power ? Math.min(p.powerSales, units) : 0;
    const shipping = active(s, 'interstate') ? p.shipments : 0;
    const sales = sum(SELLABLE, r => soldValue[r]) + powerBonus;
    cash += sales - shipping;
    const cashToSpend = cash;

    // 4. Buy: extra goods, missing materials, buildings and dice rolls
    const auto = {};
    let extraCost = 0, autoCost = 0, ownMaterials = 0;
    SELLABLE.forEach(r => {
      res[r] += p.extra[r];
      extraCost += p.extra[r] * buyPrice(s, r);
      const n = need[r] || 0;
      auto[r] = Math.max(0, n - Math.max(0, res[r]));
      autoCost += auto[r] * buyPrice(s, r);
      ownMaterials += (n - auto[r]) * sellPrice(s, r);
      res[r] += auto[r] - n;
      const wanted = auto[r] + p.extra[r] + (r === 'coal' ? p.earlyCoal : 0), limit = buyLimit(s, r);
      if (wanted > limit) blocks.push({ step: 'buy', text: `You need to buy ${wanted} ${RES_NAME[r].toLowerCase()}, but your cities sell ${limit} a turn` });
    });
    const rollTotal = sum(p.builds, b => itemRolls(s, b));
    const spend = need.cash + rollTotal + autoCost + extraCost;
    if (spend > Math.max(0, cash)) blocks.push({ step: 'buy', text: `You are $${spend - Math.max(0, cash)}k short for what you're buying` });
    cash -= spend;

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
    for (const g of s.groups) if (!g.cut) { const T = TYPES[g.type]; cap[T.makes] = (cap[T.makes] || 0) + T.store[g.level - 1] * g.count; }
    for (const b of p.builds) {
      if (b.kind === 'build' && !b.gaveUp) cap[TYPES[b.type].makes] = (cap[TYPES[b.type].makes] || 0) + TYPES[b.type].store[0];
      if (b.kind === 'upgrade' && !b.cut) { const T = TYPES[b.type]; cap[T.makes] += T.store[b.level] - T.store[b.level - 1]; }
    }
    ['iron', 'steel', 'crude', 'oil'].forEach(r => {
      if (cap[r] && res[r] > cap[r]) warnings.push({ step: 'sell', text: `${res[r]} ${RES_NAME[r].toLowerCase()} left over, but you can store ${cap[r]}` });
    });

    const bankGain = payout - deposits;
    const profit = dividends + bankGain + sales - shipping - runCost - coalCost;
    return { blocks, warnings, dividends, payout, deposits, bankGain, coalCost, runCost, coalUse, made, used, capacity,
      need, auto, autoCost, extraCost, ownMaterials, rollTotal, spend, cashToSpend, have, kept, sold, soldValue, sales, powerBonus, shipping, invest, tradeNet, cap, units, stuck,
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

  /** Carry out the planned purchases, bank deposits and share trades on s itself. */
  function applyPlan(s) {
    const p = s.plan;
    s.banks = bankSlots(s).map(b => ({ level: b.level, deposit: b.invest, invest: b.invest }));
    p.builds.forEach(b => {
      if (b.kind === 'upgrade' && removeBuilding(s, b)) addBuildings(s, { ...b, level: b.level + 1 }, 1);
      if (b.kind === 'build' && !b.gaveUp) addBuildings(s, { type: b.type, level: 1, canada: b.canada }, 1);
      if (b.kind === 'track') s.tracks++;
    });
    COMPANIES.forEach(k => {
      const st = s.stocks[k], n = p.trades[k];
      st.shares += n;
      st.step = clamp(st.step + n, 0, maxStep(s));
    });
    s.plan = emptyPlan();
  }

  /** Apply the whole turn. Returns a new state; throws if the plan can't be paid. */
  function endTurn(state) {
    const s = clone(state), f = forecast(s);
    if (f.blocks.length) throw new Error(f.blocks[0].text);
    applyPlan(s);
    s.cash = f.cash; s.res = f.res;
    s.cuts.forEach(c => { c.goods = f.stuck[c.id]; if (c.rounds) c.rounds--; });
    s.cuts.filter(c => c.rounds === 0).forEach(c => reconnect(s, c.id));
    s.events.forEach(e => { e.rounds--; });
    s.events = s.events.filter(e => e.rounds > 0);
    s.log.unshift({ turn: s.turn, profit: f.profit, cash: f.cash });
    s.turn++;
    return s;
  }

  /** Profit of a regular turn: sell what the turn makes, buy any coal it lacks. Ignores stock on hand. */
  function normalTurn(s) {
    const made = { wood: 0, coal: 0, iron: 0, steel: 0, crude: 0, oil: 0 };
    let running = 0, coalUse = 0;
    const factories = [];
    for (const g of s.groups) {
      if (g.cut) continue;
      const T = TYPES[g.type], out = outputOf(s, g.type, g.level, g), cost = runCash(s, g.type, g);
      if (T.uses) { for (let i = 0; i < g.run; i++) factories.push({ T, out, cost }); continue; }
      made[T.makes] += g.run * out;
      running += g.run * cost;
    }
    // Biggest factories first; ones with no ore left stay idle and cost nothing
    factories.sort((a, b) => b.out - a.out).forEach(({ T, out, cost }) => {
      const n = Math.min(out, made[T.uses]);
      if (!n) return;
      made[T.uses] -= n; made[T.makes] += n;
      running += cost; coalUse += T.run.coal;
    });
    const coalBought = Math.max(0, coalUse - made.coal), coalCost = coalBought * buyPrice(s, 'coal');
    made.coal = Math.max(0, made.coal - coalUse);
    const unsold = {};
    const sales = sum(SELLABLE, r => {
      const n = Math.min(made[r], sellLimit(s, r));
      unsold[r] = made[r] - n;
      return n * sellPrice(s, r);
    });
    const dividends = sum(COMPANIES, k => s.stocks[k].shares * DIVIDEND[s.stocks[k].step]);
    const bank = sum(s.banks, b => { const n = Math.min(b.invest, BANK.max[b.level - 1]); return bankReturn(n) - n; });
    return { sales, running, coalCost, dividends, bank, unsold, profit: sales - running - coalCost + dividends + bank };
  }
  /** A regular turn today against one after everything planned has been bought. */
  function compare(state, f) {
    const s = clone(state);
    applyPlan(s);
    const now = normalTurn(state), after = normalTurn(s), gain = after.profit - now.profit;
    const cost = f.need.cash + f.rollTotal + f.autoCost + f.ownMaterials + Math.max(0, -f.tradeNet);
    return { now, after, gain, cost, turns: gain > 0 && cost ? Math.ceil(cost / gain) : null };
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
    if (id === 'assembly') movePrice(s, 'oil', 2);
    if (id === 'skyscrapers') movePrice(s, 'steel', 2);
    if (id === 'kern') s.cash -= kernFine(s);
    if (!d.rounds) return;
    const e = { id, rounds: d.rounds };
    if (pick) e.pick = pick;
    if (id === 'depression') { shiftShares(s, COMPANIES, -8); s.events = s.events.filter(x => x.id !== 'war'); e.prices = priceEnd(0); }
    if (id === 'war') { s.events = s.events.filter(x => x.id !== 'depression'); e.prices = priceEnd(1); }
    // A repeat of a card that carries prices restarts it; other cards stack.
    if (e.prices) s.events = s.events.filter(x => x.id !== id);
    s.events.push(e);
  }

  /** Drop anything in the plan that no longer fits the state. */
  function normalize(s) {
    const p = s.plan, left = new Map();
    s.groups = s.groups.filter(g => g.count > 0);
    s.groups.forEach(g => { g.run = clamp(g.run, 0, g.cut && TYPES[g.type].uses ? 0 : g.count); left.set(g, g.count); });
    s.tracks = clamp(s.tracks, 0, trackCap(s));
    let room = trackCap(s) - s.tracks;
    ['major', 'minor'].forEach(k => { s.cities[k] = clamp(s.cities[k], 0, 20); });
    // Cities and buildings can be removed while cut off; drop cuts with nothing left in them
    ['major', 'minor'].forEach(k => {
      let left = s.cities[k];
      s.cuts.forEach(c => { c[k] = Math.min(c[k], left); left -= c[k]; });
    });
    s.cuts = s.cuts.filter(c => c.major || c.minor || s.groups.some(g => g.cut === c.id) || RES.some(r => c.goods[r]));
    p.builds = p.builds.filter(b => {
      if (b.kind === 'upgrade') { const g = findGroup(s, b), n = g ? left.get(g) : 0; if (n < 1 || b.level > 2) return false; left.set(g, n - 1); }
      if (b.kind === 'bankup' && (!s.banks[b.i] || s.banks[b.i].level > 2)) return false;
      if (b.kind === 'track') { if (room < 1) return false; room--; }
      return true;
    });
    COMPANIES.forEach(k => {
      const st = s.stocks[k];
      st.shares = clamp(st.shares, 0, maxShares(s)); st.step = clamp(st.step, 0, maxStep(s));
      p.trades[k] = clamp(p.trades[k], -st.shares, maxShares(s) - st.shares);
    });
    return s;
  }

  /** Bring a game saved by an earlier version up to date. */
  function migrate(s) {
    if (s.v === 1) {
      s.v = 2;
      s.tracks = sum(s.lines, l => l.tracks);
      delete s.lines; delete s.settings;
      s.events = s.events.filter(e => EVENTS[e.id] && EVENTS[e.id].rounds && e.pick !== 'rail');
      [s, ...s.events].forEach(x => { if (x.prices) SELLABLE.forEach(r => { x.prices[r] = clamp(x.prices[r], ...PRICE_TRACK[r]); }); });
    }
    if (s.v === 2) {
      s.v = 3;
      s.cities = { major: null, minor: null };
      const p = s.plan;
      p.earlyCoal = p.buy.coal; p.extra = { ...p.buy, coal: 0 };
      delete p.buy; delete p.rolls;
    }
    if (s.v === 3) {
      s.v = 4;
      ['major', 'minor'].forEach(k => { s.cities[k] = s.cities[k] || 0; });
      s.plan.builds.forEach(b => { delete b.outside; });
    }
    if (s.v === 4) {
      s.v = 5;
      s.cuts = [];
      const old = s.groups;
      s.groups = [];
      old.forEach(g => {
        const canada = g.canada && needsRoll(g.type), same = findGroup(s, { ...g, canada });
        if (same) { same.count += g.count; same.run += g.run; } else s.groups.push({ ...g, canada, cut: 0 });
      });
      s.plan.builds.forEach(b => { if (b.type && !needsRoll(b.type)) b.canada = false; });
    }
    return s;
  }

  const api = { RES, SELLABLE, RES_NAME, TYPES, TYPE_KEYS, BANK, COMPANIES, SHARE_PRICE, DIVIDEND, CHARACTERS, EVENTS, MONOPOLY,
    clone, clamp, newGame, emptyPlan, sameGroup, findGroup, addBuildings, removeBuilding, moveBuilding, active, runCash, outputOf,
    needsRoll, cutOff, reconnect, cutStorage, reachable, migrate, PRICE_TRACK, movePrice, priceSet, sellPrice, buyPrice, buildCost, upgradeCost, rollCost, rollNeeded, itemRolls, itemCost, minorBuys, sellLimit, buyLimit, compare, normalTurn, bankReturn, bankPayout, bankSlots,
    maxStep, maxShares, trackCap, tradeCash, forecast, endTurn, playEvent, kernFine, normalize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
