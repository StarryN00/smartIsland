// 运行：node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const E = require('../games/sudoku/engine.js');
const L = require('../games/sudoku/levels.js');

/** 暴力数解的个数（最多数到 2），独立于引擎的技巧求解器 */
function countSolutions(geo, grid) {
  const g = grid.slice(); let n = 0;
  (function go() {
    let best = -1, opts = null;
    for (let i = 0; i < g.length; i++) if (!g[i]) {
      const c = E.candidates(geo, g, i);
      if (!opts || c.length < opts.length) { best = i; opts = c; }
    }
    if (best < 0) { n++; return; }
    for (const d of opts) { g[best] = d; go(); g[best] = 0; if (n > 1) return; }
  })();
  return n;
}
const valid = (geo, s) => geo.units.every(u => new Set(u.cells.map(i => s[i])).size === geo.n && u.cells.every(i => s[i] >= 1 && s[i] <= geo.n));

for (const lv of [...L.all, ...Object.values(L.free)]) {
  const N = lv.size === 9 ? 6 : 25;
  test(`${lv.id} ${lv.name}`, () => {
    const geo = E.geometry(lv.size);
    let slowest = 0;
    for (let k = 0; k < N; k++) {
      const rng = E.rngFrom(lv.id + k), t = performance.now();
      if (lv.type === 'puzzle') {
        const p = E.makePuzzle({ ...lv, rng });
        slowest = Math.max(slowest, performance.now() - t);
        assert.equal(p.gap, 0, '空格数和技巧次数要达标');
        assert.ok(valid(geo, p.solution));
        assert.equal(p.puzzle.filter(v => !v).length, lv.blanks);
        assert.equal(countSolutions(geo, p.puzzle), 1, '答案唯一');
        assert.ok(E.solve(geo, p.puzzle, lv.techs).solved, '只用学过的技巧就能解开');
      } else {
        const d = E.makeDrill({ ...lv, rng });
        slowest = Math.max(slowest, performance.now() - t);
        assert.equal(d.grid[d.step.cell], 0);
        assert.equal(d.solution[d.step.cell], d.step.digit, '练习答案正确');
        assert.equal(d.step.tech, lv.tech);
        if (lv.unit) assert.equal(d.step.unit.type, lv.unit);
        if (lv.tech.startsWith('laser')) {
          const { beams, crossed } = E.lasersFor(geo, d.grid, d.step);
          assert.ok(beams.length && crossed.length, '激光要照到东西');
          assert.ok(beams.every(b => b.from !== undefined && d.grid[b.from] === d.step.digit));
        }
      }
    }
    assert.ok(slowest < 1500, '出题太慢：' + slowest + 'ms');
    console.log(lv.id, '最慢', Math.round(slowest) + 'ms');
  });
}
