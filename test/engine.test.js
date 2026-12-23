const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const blank = () => { const s = E.newGame('none', false); s.cash = 100; return s; };

test('character setups, full and Ohio', () => {
  const r = E.newGame('rockefeller', false);
  assert.equal(r.cash, 15); assert.equal(r.res.coal, 3); assert.equal(r.tracks, 6);
  assert.deepEqual(r.groups.map(g => [g.type, g.count]), [['field', 2], ['refinery', 1]]);
  const m = E.newGame('morgan', true);
  assert.equal(m.banks.length, 1); assert.equal(E.trackCap(m), 10);
  assert.equal(E.trackCap(E.newGame('vanderbilt', false)), 24);
});

test('Weyerhaeuser first turn: 4 yards, wood at $3k + $1k', () => {
  const s = E.newGame('weyerhaeuser', false); s.sell.wood = 'all';
  const f = E.forecast(s);
  assert.equal(f.runCost, 4); assert.equal(f.made.wood, 8); assert.equal(f.sales, 13 * 4);
  assert.equal(f.profit, 48); assert.equal(f.cash, 78); assert.equal(f.res.coal, 7);
});

test('railroads cost nothing to use', () => {
  const s = E.newGame('morgan', false); const f = E.forecast(s);
  assert.equal(f.runCost, 0); assert.equal(f.coalUse, 0); assert.equal(f.cash, 75);
});

test('factories turn 1 ore into 1 steel, including ore mined this turn', () => {
  const s = E.newGame('carnegie', false);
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
  s.plan.buy.coal = 1; s.plan.bonus = 'coal';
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
  assert.equal(E.sellPrice(s, 'oil'), 10); assert.equal(E.buyPrice(s, 'oil'), 5);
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

test('upgrades use this turn\'s output, before sales', () => {
  let s = blank(); s.cash = 5; s.res.steel = 1; s.sell.steel = 'all';
  E.addBuildings(s, { type: 'iron', level: 1 }, 2); s.plan.builds.push({ kind: 'upgrade', type: 'iron', level: 1 });
  assert.equal(E.forecast(s).blocks[0].step, 'build');
  s.cash = 6; assert.equal(E.forecast(s).sold.steel, 0);
  s = E.endTurn(s);
  assert.deepEqual(s.groups.map(g => [g.level, g.count, g.run]), [[1, 1, 1], [2, 1, 1]]); assert.equal(s.cash, 0);
});

test('tracks: planned builds respect the cap', () => {
  let s = E.newGame('carter', true); s.tracks = 9;
  s.plan.builds.push({ kind: 'track' }, { kind: 'track' }); E.normalize(s);
  assert.equal(s.plan.builds.length, 1); s = E.endTurn(s); assert.equal(s.tracks, 10);
});

test('a game saved by version 1 carries over', () => {
  const s = E.newGame('none', false); s.v = 1; delete s.tracks; s.lines = [{ tracks: 4, use: true }, { tracks: 2, use: false }];
  s.settings = {}; s.prices = { wood: 1, coal: 1, steel: 2, oil: 7 };
  s.events = [{ id: 'generalRail', rounds: 1 }, { id: 'marketCrash', rounds: 2 }, { id: 'strike', pick: 'rail', rounds: 1 }, { id: 'national', rounds: 2 }];
  E.normalize(E.migrate(s));
  assert.equal(s.tracks, 6); assert.deepEqual(s.events.map(e => e.id), ['national']); assert.deepEqual(s.prices, { wood: 3, coal: 3, steel: 4, oil: 7 });
  E.forecast(s);
});

test('Kern fine counts mines, fields and factories outside Canada', () => {
  const s = E.newGame('carnegie', false); E.addBuildings(s, { type: 'field', level: 1, canada: true }, 1); E.addBuildings(s, { type: 'lumber', level: 1 }, 2);
  assert.equal(E.kernFine(s), 9);
});

test('interstate shipments and power sales', () => {
  const s = blank(); s.res.steel = 5; s.power = true; s.plan.powerSales = 9; s.plan.shipments = 2; E.playEvent(s, 'interstate');
  const f = E.forecast(s); assert.equal(f.sales, 25); assert.equal(f.profit, 23);
});
