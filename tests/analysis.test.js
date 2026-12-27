const test = require('node:test');
const assert = require('node:assert');
const E = require('../games/sudoku/engine.js');
const { analyze } = require('../games/sudoku/analysis.js');

const make = (seed, size = 6, blanks = 18) => E.makePuzzle({ size, blanks, techs: E.ALL_TECHS, need: { laserBox: 3 }, rng: E.rngFrom(seed) });
/** 按给定选择方式做完一题 */
function play(p, choose, t = 3000) {
  const geo = E.geometry(p.size), g = p.puzzle.slice(), log = [];
  while (g.some(v => !v)) {
    const s = choose(geo, g) || E.nextStep(geo, g);
    log.push({ c: s.cell, v: s.digit, t, h: false }); g[s.cell] = s.digit;
  }
  return log;
}
const best = (geo, g) => E.nextStep(geo, g);
const hardest = (geo, g) => E.ALL_TECHS.slice(1).reverse().map(t => E.nextStep(geo, g, [t])).find(s => s && E.classify(geo, g, s.cell, s.digit).tech !== 'last');

test('总挑最容易的：没有可改进的', () => {
  for (let k = 0; k < 20; k++) {
    const p = make('a' + k), r = analyze({ ...p, log: play(p, best) });
    assert.equal(r.order, 1); assert.equal(r.tip, 'none'); assert.equal(r.good, 'clean'); assert.equal(r.moment, null);
  }
});
test('总挑难的：提醒先易后难，并给出当时更容易的一步', () => {
  let hit = 0;
  for (let k = 0; k < 20; k++) {
    const p = make('b' + k), r = analyze({ ...p, log: play(p, hardest) });
    if (r.tip !== 'order') continue;
    hit++;
    const { grid, step } = r.moment;
    assert.equal(grid[step.cell], 0); assert.equal(p.solution[step.cell], step.digit);
  }
  assert.ok(hit >= 12, '命中 ' + hit);
});
test('填错分两种：撞上看得见的数字，和没有证据的猜', () => {
  const p = make('c'), geo = E.geometry(6), log = play(p, best);
  const c = log[0].c, all = [1, 2, 3, 4, 5, 6].filter(v => v !== p.solution[c]);
  const seen = all.find(v => E.conflicts(geo, p.puzzle, c, v).length);
  const wrong = v => ({ c, v, t: 1000, h: false });
  const r = analyze({ ...p, log: [wrong(seen), wrong(seen), ...log] });
  assert.equal(r.clash, 2); assert.equal(r.tip, 'check'); assert.equal(r.moment.step.cell, c); assert.notEqual(r.good, 'clean');
  const c2 = p.puzzle.findIndex((v, i) => !v && E.candidates(geo, p.puzzle, i).length > 1);
  const v2 = E.candidates(geo, p.puzzle, c2).find(v => v !== p.solution[c2]);
  const r2 = analyze({ ...p, log: [{ c: c2, v: v2, t: 1, h: false }, { c: c2, v: v2, t: 1, h: false }, ...log] });
  assert.equal(r2.guess, 2); assert.equal(r2.tip, 'guess'); assert.ok(r2.moment);
});
test('卡住很久会指出来；看过提示的不算自己的', () => {
  const p = make('d'), log = play(p, best);
  log[5].t = 40000;
  const r = analyze({ ...p, log });
  assert.equal(r.tip, 'stuck'); assert.equal(r.slow.ms, 40000); assert.ok(r.moment);
  log[5].h = true;
  const r2 = analyze({ ...p, log });
  assert.equal(r2.slow, null); assert.equal(r2.helped, 1); assert.equal(r2.own, log.length - 1);
});
test('空记录（旧存档）不出错', () => {
  const r = analyze({ ...make('e'), log: [] });
  assert.equal(r.order, null); assert.equal(r.tip, 'none');
});
