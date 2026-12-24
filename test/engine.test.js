const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const blank = () => { const s = E.newGame('none', false); s.cash = 100; s.cities = { major: 5, minor: 10 }; return s; };
const play = (...a) => { const s = E.newGame(...a); s.cities = { major: 5, minor: 10 }; return s; };

test('character setups, full and Ohio', () => {
  const r = E.newGame('rockefeller', false);
  assert.equal(r.cash, 15); assert.equal(r.res.coal, 3); assert.equal(r.tracks, 6);
  assert.deepEqual(r.groups.map(g => [g.type, g.count]), [['field', 2], ['refinery', 1]]);
  const c = E.newGame('carnegie', false);
  assert.equal(c.res.wood, 3); assert.equal(c.res.coal, 3);
  const m = E.newGame('morgan', true);
  assert.equal(m.banks.length, 1); assert.equal(E.trackCap(m), 10);
  assert.equal(E.trackCap(E.newGame('vanderbilt', false)), 24);
});

test('Weyerhaeuser first turn: 4 yards, wood at $3k + $1k', () => {
  const s = play('weyerhaeuser', false); s.sell.wood = 'all';
  const f = E.forecast(s);
  assert.equal(f.runCost, 4); assert.equal(f.made.wood, 8); assert.equal(f.sales, 13 * 4);
  assert.equal(f.profit, 48); assert.equal(f.cash, 78); assert.equal(f.res.coal, 7);
});

test('railroads cost nothing to use', () => {
  const s = E.newGame('morgan', false); const f = E.forecast(s);
  assert.equal(f.runCost, 0); assert.equal(f.coalUse, 0); assert.equal(f.cash, 75);
});

test('factories turn 1 ore into 1 steel, including ore mined this turn', () => {
  const s = play('carnegie', false);
  let f = E.forecast(s);
  assert.equal(f.made.iron, 4); assert.equal(f.made.steel, 4); assert.equal(f.res.iron, 0);
  assert.equal(f.sales, 24); assert.equal(f.profit, 20);
  s.groups[0].run = 1; f = E.forecast(s);
  assert.equal(f.made.steel, 2); assert.equal(f.warnings.length, 1);
});

test('coal mined this turn cannot pay this turn', () => {
  const s = blank(); E.addBuildings(s, { type: 'coal', level: 3 }, 1); E.addBuildings(s, { type: 'steel', level: 1 }, 1); s.res.iron = 4;
  assert.equal(E.forecast(s).blocks[0].step, 'produce');
  assert.throws(() => E.endTurn(s));
  s.plan.earlyCoal = 1; s.plan.bonus = 'coal';
  assert.equal(E.forecast(s).blocks.length, 0);
});

test('cost modifiers stack, reductions floor at $1k', () => {
  const s = E.newGame('carter', false);
  assert.equal(E.runCash(s, 'coal'), 1);
  E.playEvent(s, 'pinkertons'); assert.equal(E.runCash(s, 'coal'), 1);
  E.playEvent(s, 'national'); assert.equal(E.runCash(s, 'coal'), 2);
  assert.equal(E.runCash(s, 'refinery'), 4);
});

test('Political Power cancels strikes except national', () => {
  const s = blank(); s.power = true;
  E.playEvent(s, 'generalIron'); E.playEvent(s, 'strike', 'iron'); assert.equal(E.runCash(s, 'iron'), 1);
  E.playEvent(s, 'national'); assert.equal(E.runCash(s, 'iron'), 4);
  assert.equal(E.runCash(s, 'iron', { power: true }), 3);
});

test('federal acts skip Canada', () => {
  const s = blank(); E.playEvent(s, 'fairLabor');
  assert.equal(E.runCash(s, 'field', {}), 2); assert.equal(E.outputOf(s, 'field', 1, {}), 1);
  assert.equal(E.runCash(s, 'field', { canada: true }), 1); assert.equal(E.outputOf(s, 'field', 1, { canada: true }), 2);
});

test('Depression swaps prices and build costs, then expires', () => {
  let s = blank(); s.prices.steel = 7; E.playEvent(s, 'depression');
  assert.equal(E.sellPrice(s, 'steel'), 4); assert.deepEqual(E.buildCost(s, 'steel'), { cash: 3, wood: 2 });
  assert.deepEqual(E.upgradeCost(s, 'coal', 2), { cash: 2, steel: 1 });
  for (let i = 0; i < 4; i++) { assert.ok(E.active(s, 'depression')); s = E.endTurn(s); }
  assert.equal(E.sellPrice(s, 'steel'), 7);
  E.playEvent(s, 'depression'); E.playEvent(s, 'war');
  assert.equal(E.active(s, 'depression'), undefined);
});

test('monopoly and character bonuses add; buying uses the market price', () => {
  const s = E.newGame('rockefeller', false); s.monopoly.oil = true;
  assert.equal(E.sellPrice(s, 'oil'), 10); assert.equal(E.buyPrice(s, 'oil'), 4);
});

test('price cards stay on the track; War uses the maximums, then prices return', () => {
  let s = blank(); s.prices.oil = 10;
  E.playEvent(s, 'assembly'); assert.equal(s.prices.oil, 11);
  E.playEvent(s, 'skyscrapers'); assert.equal(s.prices.steel, 6);
  E.playEvent(s, 'war'); assert.deepEqual(E.priceSet(s), { wood: 6, coal: 6, steel: 11, oil: 11 });
  s = E.endTurn(E.endTurn(s)); assert.deepEqual(E.priceSet(s), { wood: 3, coal: 3, steel: 6, oil: 11 });
});

test('banks always return 1.25x, rounded up, next turn', () => {
  let s = blank(); s.banks.push({ level: 1, deposit: 0, invest: 15 });
  assert.equal(E.forecast(s).cash, 85); assert.equal(E.forecast(s).profit, 0);
  s = E.endTurn(s); const f = E.forecast(s);
  assert.equal(f.payout, 19); assert.equal(f.profit, 4);
  E.playEvent(s, 'marketCrash'); E.playEvent(s, 'depression'); assert.equal(E.forecast(s).payout, 19);
  s.character = 'morgan'; assert.equal(E.forecast(s).payout, 19);
  assert.deepEqual(E.upgradeCost(s, 'bank', 1), { cash: 30 });
});

test('a bank bought this turn can take a deposit this turn', () => {
  const s = blank(); s.plan.builds.push({ kind: 'bank', invest: 20 });
  const n = E.endTurn(s); assert.equal(n.cash, 60); assert.deepEqual(n.banks, [{ level: 1, deposit: 20, invest: 20 }]);
});

test('shares: price climbs per share, dividends paid', () => {
  let s = blank(); s.plan.trades.AC = 3; s = E.endTurn(s);
  assert.equal(s.cash, 70); assert.equal(s.stocks.AC.step, 3); assert.equal(E.forecast(s).dividends, 18);
  s.plan.trades.AC = -2; assert.equal(E.forecast(s).tradeNet, 40);
});

test('sales pay for buildings, and All keeps the materials they need', () => {
  let s = blank(); s.cash = 0; s.res.steel = 3; s.sell.steel = 'all'; s.groups = [];
  E.addBuildings(s, { type: 'iron', level: 1 }, 2); s.groups[0].run = 0; s.plan.builds.push({ kind: 'upgrade', type: 'iron', level: 1 });
  const f = E.forecast(s);
  assert.equal(f.kept.steel, 1); assert.equal(f.sold.steel, 2); assert.equal(f.cashToSpend, 8); assert.equal(f.cash, 4); assert.equal(f.auto.steel, 0);
  s = E.endTurn(s);
  assert.deepEqual(s.groups.map(g => [g.level, g.count]), [[1, 1], [2, 1]]); assert.equal(s.cash, 4); assert.equal(s.res.steel, 0);
});

test('missing materials are bought at the market price', () => {
  const s = blank(); s.res.wood = 1; s.plan.builds.push({ kind: 'build', type: 'steel' }, { kind: 'build', type: 'iron' });
  const f = E.forecast(s);
  assert.equal(f.auto.wood, 3); assert.equal(f.autoCost, 9); assert.equal(f.cash, 100 - 10 - 2 - 9); assert.equal(f.res.wood, 0);
  s.plan.extra.wood = 1; assert.equal(E.forecast(s).auto.wood, 2); assert.equal(E.forecast(s).cash, 79);
});

test('cities cap selling and buying', () => {
  const s = blank(); s.res.steel = 25; s.res.wood = 5; s.sell.wood = 'all';
  s.cities = { major: 0, minor: 0 }; assert.equal(E.forecast(s).sales, 0);
  s.cities = { major: 2, minor: 1 };
  let f = E.forecast(s); assert.equal(f.sold.steel, 20); assert.equal(f.sold.wood, 3); assert.equal(f.res.steel, 5);
  s.character = 'weyerhaeuser'; assert.equal(E.forecast(s).sold.wood, 5);
  s.plan.earlyCoal = 2; s.plan.extra.coal = 2;
  assert.match(E.forecast(s).blocks[0].text, /buy 4 coal, but your cities sell 3/);
});

test('rolls outside a city: pay every try, plus the building if it succeeds', () => {
  const s = blank(); const b = { kind: 'build', type: 'lumber', tries: 2 }; s.plan.builds.push(b);
  assert.equal(E.forecast(s).cash, 95); assert.equal(E.rollNeeded(s, 'lumber'), 3); assert.equal(E.rollNeeded(s, 'field'), 2);
  b.gaveUp = true; assert.equal(E.forecast(s).cash, 98); assert.equal(E.endTurn(s).groups.length, 0);
  E.playEvent(s, 'pureFood'); assert.equal(E.rollNeeded(s, 'lumber'), 1); assert.equal(E.rollCost(s, 'lumber'), 2);
  assert.equal(E.rollNeeded(s, 'lumber', true), 3); assert.equal(E.rollCost(s, 'lumber', true), 1);
  b.gaveUp = false; b.canada = true; const n = E.endTurn(s); assert.equal(n.cash, 95); assert.equal(n.groups[0].canada, true);
  s.plan.builds = [{ kind: 'build', type: 'steel' }]; assert.equal(E.forecast(s).rollTotal, 0);
});

test('comparison uses a regular turn, not stock on hand', () => {
  const s = play('carnegie', false); s.cash = 100; s.res.steel = 50;
  let c = E.compare(s, E.forecast(s));
  assert.equal(c.now.profit, 24 - 4 - 6); assert.equal(c.gain, 0); assert.equal(c.turns, null);
  s.plan.builds.push({ kind: 'build', type: 'coal' });
  c = E.compare(s, E.forecast(s));
  assert.equal(c.after.profit, 24 - 6); assert.equal(c.gain, 4); assert.equal(c.cost, 2 + 1 + 3); assert.equal(c.turns, 2);
});

test('comparison: idle factories cost nothing, city limits leave goods unsold', () => {
  const s = blank(); E.addBuildings(s, { type: 'steel', level: 1 }, 1);
  assert.equal(E.normalTurn(s).profit, 0);
  E.addBuildings(s, { type: 'lumber', level: 3 }, 1); s.cities = { major: 0, minor: 1 };
  const n = E.normalTurn(s); assert.equal(n.unsold.wood, 2); assert.equal(n.profit, 8);
});

test('tracks: planned builds respect the cap', () => {
  let s = E.newGame('carter', true); s.tracks = 9;
  s.plan.builds.push({ kind: 'track' }, { kind: 'track' }); E.normalize(s);
  assert.equal(s.plan.builds.length, 1); s = E.endTurn(s); assert.equal(s.tracks, 10);
});

test('a game saved by version 1 carries over', () => {
  const s = E.newGame('none', false); s.v = 1; delete s.tracks; s.lines = [{ tracks: 4, use: true }, { tracks: 2, use: false }];
  s.settings = {}; delete s.cities; s.plan = { bonus: null, buy: { wood: 0, coal: 2, steel: 1, oil: 0 }, builds: [], rolls: {}, trades: { AC: 0, DC: 0, Ford: 0 }, shipments: 0, powerSales: 0 }; s.prices = { wood: 1, coal: 1, steel: 2, oil: 7 };
  s.events = [{ id: 'generalRail', rounds: 1 }, { id: 'marketCrash', rounds: 2 }, { id: 'strike', pick: 'rail', rounds: 1 }, { id: 'national', rounds: 2 }];
  E.normalize(E.migrate(s));
  assert.equal(s.tracks, 6); assert.deepEqual(s.events.map(e => e.id), ['national']); assert.deepEqual(s.prices, { wood: 3, coal: 3, steel: 4, oil: 7 });
  assert.equal(s.v, 5); assert.equal(s.plan.earlyCoal, 2); assert.equal(s.plan.extra.steel, 1); assert.equal(E.forecast(s).coalCost, 6);
  assert.deepEqual(s.cities, { major: 0, minor: 0 });
});

test('Kern fine counts mines, fields and factories outside Canada', () => {
  const s = E.newGame('carnegie', false); E.addBuildings(s, { type: 'field', level: 1, canada: true }, 1); E.addBuildings(s, { type: 'lumber', level: 1 }, 2);
  assert.equal(E.kernFine(s), 9);
});

test('interstate shipments and power sales', () => {
  const s = blank(); s.res.steel = 5; s.power = true; s.plan.powerSales = 9; s.plan.shipments = 2; E.playEvent(s, 'interstate');
  const f = E.forecast(s); assert.equal(f.sales, 25); assert.equal(f.profit, 23);
});

test('factories are never in Canada', () => {
  const s = blank(); E.addBuildings(s, { type: 'steel', level: 1, canada: true }, 1); assert.equal(s.groups[0].canada, false);
  s.v = 4; delete s.cuts; s.groups = [{ type: 'steel', level: 1, canada: true, power: false, count: 1, run: 0 }, { type: 'steel', level: 1, canada: false, power: false, count: 2, run: 2 }];
  E.normalize(E.migrate(s)); assert.deepEqual(s.groups.map(g => [g.canada, g.count, g.run]), [[false, 3, 2]]);
});

test('cut-off buildings run into their own storage, then goods return after 3 rounds', () => {
  let s = E.newGame('carnegie', false); s.cash = 100; s.res.wood = 7; s.res.coal = 7; s.cities = { major: 2, minor: 1 };
  E.cutOff(s, { rounds: 3, major: 1, minor: 0, take: [[s.groups[0], 1]] }); E.normalize(s);
  assert.equal(E.sellLimit(s, 'steel'), 10); assert.equal(s.groups.length, 3);
  let f = E.forecast(s);
  assert.equal(f.made.iron, 2); assert.equal(f.made.steel, 2); assert.equal(f.stuck[1].iron, 2); assert.equal(f.runCost, 4);
  s = E.endTurn(s); s = E.endTurn(s); assert.equal(s.cuts[0].goods.iron, 4); assert.equal(s.cuts[0].rounds, 1);
  assert.ok(E.forecast(s).warnings.some(w => /room for only 0 of 2/.test(w.text)));
  s = E.endTurn(s);
  assert.equal(s.cuts.length, 0); assert.equal(s.res.iron, 4); assert.equal(E.sellLimit(s, 'steel'), 20);
  assert.deepEqual(s.groups.map(g => [g.type, g.count, g.run]), [['iron', 2, 2], ['steel', 1, 1]]);
});

test('a cut-off factory cannot run; an open-ended cut waits for reconnect', () => {
  let s = E.newGame('carnegie', false); s.cities = { major: 1, minor: 0 };
  E.cutOff(s, { rounds: null, major: 0, minor: 0, take: [[s.groups[1], 1]] }); E.normalize(s);
  const f = E.forecast(s); assert.equal(f.made.steel, 0); assert.equal(f.runCost, 2); assert.equal(f.coalUse, 0);
  s = E.endTurn(s); assert.equal(s.cuts[0].rounds, null);
  E.reconnect(s, s.cuts[0].id); assert.equal(s.cuts.length, 0); assert.equal(E.forecast(s).made.steel, 4);
});

test('upgrading a cut-off building keeps it cut off', () => {
  let s = blank(); E.addBuildings(s, { type: 'coal', level: 1 }, 1);
  E.cutOff(s, { rounds: null, major: 0, minor: 0, take: [[s.groups[0], 1]] });
  s.plan.builds.push({ kind: 'upgrade', type: 'coal', level: 1, cut: 1 }); E.normalize(s);
  s = E.endTurn(s); assert.deepEqual([s.groups[0].level, s.groups[0].cut], [2, 1]);
});
