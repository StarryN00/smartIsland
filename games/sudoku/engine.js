/*
 * 数独引擎：纯逻辑，不碰界面。浏览器和 Node（测试）都能用。
 *
 * 核心思路：不是「先挖空、再算难度」，而是「只用孩子学过的技巧能解开，才允许挖这个空」。
 * 所以每一关都保证：答案唯一、不需要猜、不会超纲。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SudokuEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 宫的形状：bw 宽、bh 高
  const SHAPES = { 4: { bw: 2, bh: 2 }, 6: { bw: 3, bh: 2 }, 9: { bw: 3, bh: 3 } };
  const cache = {};

  /** 棋盘几何信息：行、列、宫，以及每个格子的「邻居」 */
  function geometry(n) {
    if (cache[n]) return cache[n];
    const { bw, bh } = SHAPES[n];
    const rows = [], cols = [], boxes = [];
    for (let i = 0; i < n; i++) {
      rows.push({ type: 'row', cells: [] });
      cols.push({ type: 'col', cells: [] });
      boxes.push({ type: 'box', cells: [] });
    }
    const cells = [];
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n), c = i % n;
      const b = Math.floor(r / bh) * (n / bw) + Math.floor(c / bw);
      cells.push({ r, c, b });
      rows[r].cells.push(i); cols[c].cells.push(i); boxes[b].cells.push(i);
    }
    const peers = cells.map(({ r, c, b }, i) => {
      const s = new Set([...rows[r].cells, ...cols[c].cells, ...boxes[b].cells]);
      s.delete(i);
      return [...s];
    });
    return (cache[n] = { n, bw, bh, cells, rows, cols, boxes, units: [...rows, ...cols, ...boxes], peers });
  }

  /** 可复现的随机数（「今日一题」用日期做种子） */
  function rngFrom(seed) {
    let h = 2166136261;
    for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return function () {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const canPlace = (geo, grid, i, d) => !geo.peers[i].some(p => grid[p] === d);

  function candidates(geo, grid, i) {
    const out = [];
    for (let d = 1; d <= geo.n; d++) if (canPlace(geo, grid, i, d)) out.push(d);
    return out;
  }

  // ---------- 四种技巧。每个都返回「当前能用这招的所有位置」 ----------

  /** 最后一格：一排（或一宫）只剩一个空 */
  function findLast(geo, grid) {
    const out = [];
    for (const unit of geo.units) {
      const empty = unit.cells.filter(i => !grid[i]);
      if (empty.length !== 1) continue;
      const have = new Set(unit.cells.map(i => grid[i]));
      for (let d = 1; d <= geo.n; d++) if (!have.has(d)) out.push({ tech: 'last', cell: empty[0], digit: d, unit });
    }
    return out;
  }

  /** 排除法：某个数字在这个单元里只剩一个位置可放 */
  function findLaser(geo, grid, units, tech) {
    const out = [];
    for (const unit of units) {
      const have = new Set(unit.cells.map(i => grid[i]));
      for (let d = 1; d <= geo.n; d++) {
        if (have.has(d)) continue;
        const spots = unit.cells.filter(i => !grid[i] && canPlace(geo, grid, i, d));
        if (spots.length === 1) out.push({ tech, cell: spots[0], digit: d, unit });
      }
    }
    return out;
  }

  /** 唯一余数：某个格子只剩一个数字可填 */
  function findDetective(geo, grid) {
    const out = [];
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]) continue;
      const c = candidates(geo, grid, i);
      if (c.length === 1) out.push({ tech: 'detective', cell: i, digit: c[0], unit: null });
    }
    return out;
  }

  const FINDERS = {
    last: findLast,
    laserBox: (geo, grid) => findLaser(geo, grid, geo.boxes, 'laserBox'),
    laserLine: (geo, grid) => findLaser(geo, grid, [...geo.rows, ...geo.cols], 'laserLine'),
    detective: findDetective,
  };
  const ALL_TECHS = ['last', 'laserBox', 'laserLine', 'detective'];

  /** 按技巧顺序找下一步 */
  function nextStep(geo, grid, techs = ALL_TECHS, rng) {
    for (const t of techs) {
      const found = FINDERS[t](geo, grid);
      if (found.length) return found[rng ? Math.floor(rng() * found.length) : 0];
    }
    return null;
  }

  /** 孩子填对了一格：判断他可能用了哪一招（先看这一关正在练的技巧） */
  function classify(geo, grid, cell, digit, techs = []) {
    for (const t of new Set([...techs, ...ALL_TECHS])) {
      const s = FINDERS[t](geo, grid).find(x => x.cell === cell && x.digit === digit);
      if (s) return s;
    }
    return null;
  }

  /** 只用给定技巧求解；返回 { solved, steps, counts }，steps 里带每一步之前的盘面 */
  function solve(geo, grid, techs, rng) {
    const g = grid.slice(), steps = [], counts = {};
    let s;
    while ((s = nextStep(geo, g, techs, rng))) {
      steps.push({ ...s, before: g.slice() });
      counts[s.tech] = (counts[s.tech] || 0) + 1;
      g[s.cell] = s.digit;
    }
    return { solved: g.every(Boolean), steps, counts };
  }

  /** 随机生成一个完整答案 */
  function fullGrid(geo, rng) {
    const grid = new Array(geo.n * geo.n).fill(0);
    (function fill() {
      // 每次选可能性最少的格子，避免 9 宫回溯过久
      let best = -1, opts = null;
      for (let i = 0; i < grid.length; i++) {
        if (grid[i]) continue;
        const c = candidates(geo, grid, i);
        if (!opts || c.length < opts.length) { best = i; opts = c; if (c.length < 2) break; }
      }
      if (best < 0) return true;
      for (const d of shuffle(opts, rng)) {
        grid[best] = d;
        if (fill()) return true;
      }
      grid[best] = 0;
      return false;
    })();
    return grid;
  }

  /**
   * 出一道题。
   * @param {object} o size 边长；blanks 空格数；techs 允许的技巧（按优先级）；need 至少要用到几次某技巧
   */
  function makePuzzle({ size, blanks, techs, need = {}, rng = Math.random }) {
    const geo = geometry(size);
    let best = null;
    for (let attempt = 0; attempt < 120; attempt++) {
      const solution = fullGrid(geo, rng);
      const puzzle = solution.slice();
      let empty = 0;
      for (const i of shuffle([...puzzle.keys()], rng)) {
        if (empty >= blanks) break;
        const keep = puzzle[i];
        puzzle[i] = 0;
        if (solve(geo, puzzle, techs).solved) empty++;
        else puzzle[i] = keep;
      }
      const { counts } = solve(geo, puzzle, techs);
      // 差距越小越好；0 表示完全满足要求
      let gap = blanks - empty;
      for (const t in need) gap += Math.max(0, need[t] - (counts[t] || 0));
      if (!best || gap < best.gap) best = { size, puzzle, solution, gap };
      if (gap === 0) break;
    }
    return best;
  }

  /**
   * 出一道「单招练习」：盘面停在正好能用这一招的时刻。
   * unit 可指定 row / col / box（用于「最后一格」分开教）
   */
  function makeDrill({ size, tech, unit, blanks, rng = Math.random }) {
    const geo = geometry(size);
    const techs = tech === 'last' ? ['last'] : ['last', tech, ...ALL_TECHS.filter(t => t !== 'last' && t !== tech)];
    for (let attempt = 0; attempt < 400; attempt++) {
      const { puzzle, solution } = makePuzzle({ size, blanks, techs, rng });
      const picks = solve(geo, puzzle, techs, rng).steps.filter(s => {
        if (s.tech !== tech || (unit && s.unit.type !== unit)) return false;
        // 盘面太满就看不出技巧了
        return tech === 'last' || s.before.filter(v => !v).length >= size;
      });
      if (picks.length) {
        const s = picks[Math.floor(rng() * picks.length)];
        return { size, grid: s.before, solution, step: { tech: s.tech, cell: s.cell, digit: s.digit, unit: s.unit } };
      }
    }
    throw new Error('练习题生成失败：' + size + ' ' + tech);
  }

  /** 与某格填某数冲突的位置 */
  const conflicts = (geo, grid, cell, digit) => geo.peers[cell].filter(p => grid[p] === digit);

  /** 激光：解释「为什么单元里其他空格放不了这个数」 */
  function lasersFor(geo, grid, step) {
    const beams = new Map(), crossed = [];
    for (const i of step.unit.cells) {
      if (grid[i] || i === step.cell) continue;
      const src = conflicts(geo, grid, i, step.digit);
      const a = geo.cells[i];
      const row = src.find(p => geo.cells[p].r === a.r);
      const col = src.find(p => geo.cells[p].c === a.c);
      const from = row !== undefined ? row : col !== undefined ? col : src[0];
      const dir = row !== undefined ? 'row' : col !== undefined ? 'col' : 'box';
      beams.set(from + dir, { from, dir });
      crossed.push(i);
    }
    return { beams: [...beams.values()], crossed };
  }

  return { geometry, rngFrom, candidates, conflicts, nextStep, classify, solve, makePuzzle, makeDrill, lasersFor, ALL_TECHS };
});
