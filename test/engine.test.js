const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const blank = () => { const s = E.newGame('none', false); s.cash = 100; return s; };

test('character setups, full and Ohio', () => {
  const r = E.newGame('rockefeller', false);
  assert.equal(r.cash, 15); assert.equal(E.trackCount(r), 6);
  assert.deepEqual(r.groups.map(g => [g.type, g.count]), [['field', 2], ['refinery', 1]]);
  const m = E.newGame('morgan', true);
  assert.equal(m.banks.length, 1); assert.equal(E.trackCap(m), 10);
  assert.equal(E.trackCap(E.newGame('vanderbilt', false)), 24);
});

test('Weyerhaeuser first turn: 6 yards, 7 track', () => {
  const s = E.newGame('weyerhaeuser', false); s.sell.wood = 'all';
  const f = E.forecast(s);
  assert.equal(f.runCost, 6); assert.equal(f.railCost, 3); assert.equal(f.railCoal, 3);
  assert.equal(f.made.wood, 12); assert.equal(f.sales, 17 * 3);
  assert.equal(f.profit, 51 - 9); assert.equal(f.cash, 30 + 42); assert.equal(f.res.coal, 4);
});

test('railroads round up per line', () => {
  const s = blank(); s.res.coal = 9; s.lines = [{ tracks: 4, use: true }, { tracks: 1, use: true }, { tracks: 3, use: false }];
  const f = E.forecast(s);
  assert.equal(f.railCost, 3); assert.equal(f.railCoal, 3);
});

test('Vanderbilt runs railroads free, even in a national strike', () => {
  const s = E.newGame('vanderbilt', false); E.playEvent(s, 'national');
  const f = E.forecast(s); assert.equal(f.railCost + f.railCoal, 0);
});

test('factories turn 1 ore into 1 steel, limited by ore on hand', () => {
  const s = E.newGame('carnegie', false); s.res.iron = 3;
  let f = E.forecast(s);
  assert.equal(f.made.steel, 3); assert.equal(f.res.iron, 4); assert.equal(f.sales, 12);
  s.settings.sameTurnOre = true; f = E.forecast(s);
  assert.equal(f.made.steel, 4); assert.equal(f.res.iron, 3);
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
  assert.equal(E.sellPrice(s, 'steel'), 1); assert.deepEqual(E.buildCost(s, 'steel'), { cash: 3, wood: 2 });
  assert.deepEqual(E.upgradeCost(s, 'coal', 2), { cash: 2, steel: 1 });
  for (let i = 0; i < 4; i++) { assert.ok(E.active(s, 'depression')); s = E.endTurn(s); }
  assert.equal(E.sellPrice(s, 'steel'), 7);
  E.playEvent(s, 'depression'); E.playEvent(s, 'war');
  assert.equal(E.active(s, 'depression'), undefined);
});

test('monopoly and character bonuses add; buying uses the market price', () => {
  const s = E.newGame('rockefeller', false); s.monopoly.oil = true;
  assert.equal(E.sellPrice(s, 'oil'), 9); assert.equal(E.buyPrice(s, 'oil'), 4);
});

test('banks: deposit now, 1.5x rounded up next turn', () => {
  let s = blank(); s.banks.push({ level: 1, deposit: 0, invest: 15 });
  assert.equal(E.forecast(s).cash, 85); assert.equal(E.forecast(s).profit, 0);
  s = E.endTurn(s); const f = E.forecast(s);
  assert.equal(f.payout, 23); assert.equal(f.profit, 8);
  E.playEvent(s, 'marketCrash'); assert.equal(E.forecast(s).payout, 19);
  s.character = 'morgan'; assert.equal(E.forecast(s).payout, 23);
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
  s.settings.sharesMovePrice = false; assert.equal(E.forecast(s).tradeNet, 50);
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
  let s = E.newGame('carter', true); s.lines[0].tracks = 9;
  s.plan.builds.push({ kind: 'track', line: 0 }, { kind: 'track', line: 'new' }); E.normalize(s);
  assert.equal(s.plan.builds.length, 1); s = E.endTurn(s); assert.equal(s.lines[0].tracks, 10);
});

test('Kern fine counts mines, fields and factories outside Canada', () => {
  const s = E.newGame('carnegie', false); E.addBuildings(s, { type: 'field', level: 1, canada: true }, 1); E.addBuildings(s, { type: 'lumber', level: 1 }, 2);
  assert.equal(E.kernFine(s), 9);
});

test('interstate shipments and power sales', () => {
  const s = blank(); s.res.steel = 5; s.power = true; s.plan.powerSales = 9; s.plan.shipments = 2; E.playEvent(s, 'interstate');
  const f = E.forecast(s); assert.equal(f.sales, 15); assert.equal(f.profit, 13);
});
