/*
 * 做题策略分析：根据孩子每一步填在哪、填什么、想了多久，还原盘面，看有没有更容易的走法。
 *
 * 只能看到「填了什么」，看不到「怎么想的」，所以结论都是推测，措辞要留余地。
 * 「更优」的意思是：当时盘面上有更简单的技巧可用，先填它会更轻松。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.SudokuAnalysis = factory(root.SudokuEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  // 每种技巧的难度；0 = 看不出用了哪种技巧
  const COST = { last: 1, laserBox: 2, laserLine: 3, detective: 3 };
  const NO_TECH = 4;

  /**
   * @param {object} g { size, puzzle, solution, log }
   *   log 每次填数一条：{ c 格子, v 数字, t 想了多少毫秒, h 是否看过提示 }，填错的也在内
   */
  function analyze({ size, puzzle, solution, log }) {
    const geo = E.geometry(size), grid = puzzle.slice();
    const r = { own: 0, easy: 0, clash: 0, guess: 0, hard: 0, helped: 0, time: {}, slow: null };
    const detours = [], clashes = [], guesses = [], times = [];
    let wait = 0;
    log.forEach((m, i) => {
      const right = m.v === solution[m.c];
      wait += m.t; // 填错再填对，算同一格的思考时间
      if (!right) {
        const bad = E.conflicts(geo, grid, m.c, m.v).length > 0;
        if (bad) { r.clash++; clashes.push(i); } else { r.guess++; guesses.push(i); }
        return;
      }
      if (m.h) r.helped++;
      else {
        const mine = E.classify(geo, grid, m.c, m.v), best = E.nextStep(geo, grid);
        const a = mine ? COST[mine.tech] : NO_TECH, b = best ? COST[best.tech] : NO_TECH;
        r.own++;
        if (a <= b) r.easy++; else detours.push({ i, gap: a - b });
        if (mine) {
          if (a > 1) r.hard++;
          const t = r.time[mine.tech] || (r.time[mine.tech] = { n: 0, ms: 0 });
          t.n++; t.ms += wait;
        }
        times.push({ i, ms: wait, tech: best && best.tech });
      }
      wait = 0;
      grid[m.c] = m.v;
    });

    // 明显比平时久的一步：至少 20 秒，并且是自己中间水平的 3 倍
    const mid = times.map(x => x.ms).sort((a, b) => a - b)[Math.floor(times.length / 2)] || 0;
    const top = times.reduce((a, b) => (b.ms > (a ? a.ms : 0) ? b : a), null);
    if (top && top.ms >= 20000 && top.ms >= mid * 3) r.slow = { i: top.i, ms: top.ms, tech: top.tech };

    r.order = r.own ? r.easy / r.own : null; // 「先易后难」的比例
    // 只挑一条最值得改进的，孩子记得住
    let at = null;
    if (r.clash >= 2) { r.tip = 'check'; at = clashes[0]; }
    else if (r.guess >= 2) { r.tip = 'guess'; at = guesses[0]; }
    else if (detours.length >= 2 && r.order < 0.75) { r.tip = 'order'; at = detours.reduce((a, b) => (b.gap > a.gap ? b : a)).i; }
    else if (r.slow) { r.tip = 'stuck'; at = r.slow.i; }
    else r.tip = 'none';
    r.good = !r.clash && !r.guess && !r.helped ? 'clean' : r.own >= 4 && r.order >= 0.8 ? 'order' : r.hard >= 3 ? 'skill' : 'steady';
    r.moment = at === null ? null : momentAt(geo, { puzzle, solution, log }, at, r.tip);
    return r;
  }

  /** 回到第 at 步之前的盘面，给出当时值得看的一步 */
  function momentAt(geo, { puzzle, solution, log }, at, tip) {
    const grid = puzzle.slice();
    for (const m of log.slice(0, at)) if (m.v === solution[m.c]) grid[m.c] = m.v;
    const c = log[at].c;
    // 填错：讲讲这一格本来怎么推出来；其他：讲当时最容易的一步
    const step = ((tip === 'check' || tip === 'guess') && E.classify(geo, grid, c, solution[c])) || E.nextStep(geo, grid);
    return step ? { grid, step } : null;
  }

  return { analyze };
});
