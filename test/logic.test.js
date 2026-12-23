const test = require('node:test');
const assert = require('node:assert');
require('../logic.js');
const L = globalThis.Logic;

const at = (d, h = 9, m = 0) => new Date(2026, 11, d, h, m).getTime();
const key = (d) => L.dayKey(at(d));
const plain = () => 0.9;
const finish = (s, d) => L.open(s, key(d)).forEach((t) => L.tick(s, at(d), t.id, plain));
const TOTAL = 14;

test('a day turns gold only on the last subtask', () => {
  const s = L.freshState(at(22));
  const ids = L.tasks(s, key(22)).map((t) => t.id);
  assert.equal(ids.length, TOTAL);
  ids.slice(0, -1).forEach((id) => assert.equal(L.tick(s, at(22), id, plain).gold, false));
  assert.equal(L.tick(s, at(22), ids.at(-1), plain).gold, true);
  assert.equal(L.progress(s, key(22)), 1);
});

test('finishing every subtask clears the category and pays its bonus', () => {
  const s = L.freshState(at(22));
  assert.equal(L.tick(s, at(22), 'c1s0', plain).cleared, null);
  assert.equal(L.tick(s, at(22), 'c1s1', plain).cleared.name, 'Exercise');
  assert.equal(L.stars(s), 10 + 20 + 25);
  L.untick(s, key(22), 'c1s1');
  assert.equal(L.stars(s), 10);
});

test('a category without subtasks is one task and pays no bonus', () => {
  const s = L.freshState(at(22));
  s.habits = [{ id: 'g', name: 'Gym', week: L.ALL_WEEK, subs: [] }];
  const got = L.tick(s, at(22), 'g', plain);
  assert.equal(got.gold, true);
  assert.equal(got.cleared, null);
  assert.equal(L.stars(s), 110);
});

test('the multiplier lasts an hour from the last tick, also at 5x', () => {
  const s = L.freshState(at(22));
  assert.equal(L.tick(s, at(22, 9), 'c0s0', plain).combo, 1);
  assert.equal(L.tick(s, at(22, 9, 59), 'c0s1', plain).combo, 2);
  assert.equal(L.tick(s, at(22, 10, 58), 'c0s2', plain).combo, 3);
  assert.equal(L.nextCombo(s, at(22, 11, 58)), 1);
  for (const id of ['c0s3', 'c1s0']) L.tick(s, at(22, 11), id, plain);
  assert.equal(s.combo.n, 5);
  assert.equal(L.nextCombo(s, at(22, 11, 59)), 5);
  assert.equal(L.nextCombo(s, at(22, 12)), 1);
});

test('undo takes stars and gold back, and ticking again pays the same', () => {
  const s = L.freshState(at(22));
  finish(s, 22);
  const before = L.stars(s);
  L.untick(s, key(22), 'c0s0');
  assert.equal(L.isGold(s, key(22)), false);
  const again = L.tick(s, at(22, 9, 5), 'c0s0', () => 0);
  assert.equal(again.crit, 1);
  assert.equal(again.combo, 1);
  assert.equal(L.stars(s), before);
});

test('an undo resets the multiplier, and ticking the same habit again starts a new hour', () => {
  const s = L.freshState(at(22));
  L.tick(s, at(22, 9), 'c0s0', plain);
  L.tick(s, at(22, 9, 1), 'c0s1', plain);
  assert.equal(L.nextCombo(s, at(22, 9, 2)), 3);
  const other = structuredClone(s);
  L.untick(s, key(22), 'c0s1', at(22, 9, 2));
  assert.equal(L.nextCombo(s, at(22, 9, 3)), 1);
  // The other device still has the old multiplier, and the reset wins on both.
  assert.equal(L.merge(s, other).combo.n, 0);
  assert.equal(L.merge(other, s).combo.n, 0);
  assert.equal(L.tick(s, at(22, 9, 4), 'c0s1', plain).combo, 1);
  assert.equal(L.nextCombo(s, at(22, 10, 3)), 2);
  assert.equal(L.tick(s, at(22, 10, 3), 'c0s2', plain).combo, 2);
  assert.equal(L.nextCombo(s, at(22, 10, 4)), 3);
});

test('ticking twice or ticking something unknown does nothing', () => {
  const s = L.freshState(at(22));
  L.tick(s, at(22), 'c0s0', plain);
  assert.equal(L.tick(s, at(22), 'c0s0', plain), null);
  assert.equal(L.tick(s, at(22), 'nope', plain), null);
});

test('crit odds', () => {
  assert.deepEqual([0, 0.05, 0.2, 0.5].map(L.rollMultiplier), [20, 5, 2, 1]);
});

test('streak survives an unfinished today and breaks on a missed day', () => {
  const s = L.freshState(at(20));
  finish(s, 20); finish(s, 21);
  assert.equal(L.streak(s, key(22)), 2);
  finish(s, 22);
  assert.equal(L.streak(s, key(22)), 3);
  assert.equal(L.streak(s, key(24)), 0);
});

test('a weekday with nothing due does not break the streak', () => {
  const s = L.freshState(at(20));
  s.habits.forEach((h) => (h.week = [0, 2])); // 20 Dec 2026 is a Sunday
  finish(s, 20);
  assert.equal(L.rollover(s, key(22)), null);
  assert.equal(L.streak(s, key(22)), 1);
});

test('rollover reports the lost streak and the categories missed', () => {
  const s = L.freshState(at(20));
  finish(s, 20); finish(s, 21);
  s.lastSeen = key(22);
  L.tick(s, at(22), 'c1s0', plain); L.tick(s, at(22), 'c1s1', plain);
  const lost = L.rollover(s, key(23));
  assert.equal(lost.streak, 2);
  assert.equal(lost.missedDays, 1);
  assert.deepEqual(lost.missed, ['Routines', 'Nutrition', 'Maintenance']);
  assert.equal(L.rollover(s, key(23)), null);
});

test('rollover after days away counts every missed day', () => {
  const s = L.freshState(at(20));
  finish(s, 20);
  assert.equal(L.rollover(s, key(24)).missedDays, 3);
});

test('dread rises through the day, falls with ticks and ends at zero', () => {
  const s = L.freshState(at(22));
  assert.ok(L.dread(s, at(22, 23)) > L.dread(s, at(22, 12)));
  const before = L.dread(s, at(22, 20));
  L.tick(s, at(22), 'c0s0', plain);
  assert.ok(L.dread(s, at(22, 20)) < before);
  finish(s, 22);
  assert.equal(L.dread(s, at(22, 23)), 0);
});

test('the year chart grades each day and keeps it after an edit', () => {
  const s = L.freshState(at(19));
  L.tick(s, at(19), 'c0s0', plain);
  finish(s, 20);
  L.open(s, key(22)).slice(0, 10).forEach((t) => L.tick(s, at(22), t.id, plain));
  s.habits.push({ id: 'x', name: 'New', week: L.ALL_WEEK, subs: [] });
  const grade = (d) => L.heat(s, key(d), key(22));
  assert.deepEqual([18, 19, 20, 21, 22, 23].map(grade), ['before', 'l1', 'gold', 'miss', 'l3', 'future']);
});

test('misses count only days since the start', () => {
  const s = L.freshState(at(20));
  assert.equal(L.missesInWeek(s, L.tasks(s, key(22))[0], key(22)), 2);
});

test('data from the first prototype upgrades', () => {
  const flat = (names) => ({
    habits: names.map((name, i) => ({ id: 'h' + i, name, week: L.ALL_WEEK.slice() })), days: {}, start: key(21), lastSeen: key(21),
  });
  const untouched = L.upgrade(flat(['Morning routine', 'Gym', 'Cook', 'Dishes', 'Clean', 'Evening routine']), at(22));
  assert.equal(L.tasks(untouched, key(22)).length, TOTAL);

  const used = flat(['Gym', 'Read']);
  used.days[key(21)] = { ticks: { h0: { stars: 10, crit: 1 }, h1: { stars: 15, crit: 1 } }, rolls: { h0: 1 }, gold: true };
  L.upgrade(used, at(22));
  assert.equal(L.stars(used), 125);
  assert.equal(L.streak(used, key(22)), 1);
  assert.equal(L.tick(used, at(22), 'h0', plain).stars, 10);
});

test('a task pays its own score, and changing it leaves earned halos alone', () => {
  const s = L.freshState(at(22));
  s.habits[1].subs[1].worth = 50;
  assert.equal(L.tick(s, at(22, 9), 'c1s1', plain).stars, 50);
  s.habits[1].subs[1].worth = 5;
  assert.equal(L.stars(s), 50);
  assert.deepEqual(['', 0, -3, 'x', 4.6, 5000].map((worth) => L.worth({ worth })), [10, 10, 10, 10, 5, 999]);
});

test('one pool splits evenly over two tablets, in order', () => {
  const s = L.freshState(at(22)), names = (list) => L.split(list).map((part) => part.map((h) => h.name));
  assert.deepEqual(names(s.habits), [['Routines', 'Exercise'], ['Nutrition', 'Maintenance']]);
  assert.deepEqual(names(s.habits.slice(0, 1)), [['Routines'], []]);
  assert.deepEqual(names([]), [[], []]);
});

test('Roman numerals', () => {
  assert.deepEqual([1, 4, 9, 13, 14, 40, 99].map(L.roman), ['I', 'IV', 'IX', 'XIII', 'XIV', 'XL', 'XCIX']);
});

test('the bonus stays at 5x while the ticks keep coming', () => {
  const s = L.freshState(at(22)), ids = L.tasks(s, L.dayKey(at(22, 9))).map((t) => t.id);
  assert.deepEqual(ids.slice(0, 8).map((id, i) => L.tick(s, at(22, 9, i), id, plain).combo), [1, 2, 3, 4, 5, 5, 5, 5]);
});

test('big halo counts get short and are never rounded up', () => {
  assert.deepEqual([0, 950, 1200, 9999, 10000, 12399, 123999, 999999, 1e6, 1239999, 12.3e6, 2e9].map(L.short),
    ['0', '950', '1,200', '9,999', '10K', '12.3K', '123K', '999K', '1M', '1.23M', '12.3M', '2B']);
});

test('the brief for the phone lists what is open today and due each weekday', () => {
  const s = L.freshState(at(22));
  L.tick(s, at(22, 9), 'c0s0', plain);
  s.habits[1].week = [1];
  const b = L.brief(s, at(22, 9));
  assert.equal(b.day, L.dayKey(at(22, 9)));
  assert.equal(b.open.includes('Morning make bed'), false);
  assert.equal(b.week.length, 7);
  assert.deepEqual(b.combo, { n: 1, until: at(22, 9) + L.COMBO_MS });
  assert.deepEqual(L.brief(s, at(22, 9), [{ text: 'Go.' }]).quotes, [{ text: 'Go.' }]);
  assert.equal(b.week[1].length - b.week[0].length, 2);
});

test('an untouched day is at 0%, with a little fire left in the vial', () => {
  const s = L.freshState(at(22)), all = L.tasks(s, key(22));
  assert.equal(L.progress(s, key(22)), 0);
  assert.ok(L.level(0) > 0 && L.level(0) < 0.1);
  assert.equal(L.level(1), 1);
  L.tick(s, at(22), all[0].id, plain);
  assert.equal(L.progress(s, key(22)), 1 / all.length);
});
