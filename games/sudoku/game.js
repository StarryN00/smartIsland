/*
 * 数独游戏界面：关卡地图、讲解、单招练习、完整题目。
 * 孩子能听懂的叫法：横排 = 行，竖排 = 列，小房子 = 宫。
 */
(function (Island) {
  'use strict';
  const E = window.SudokuEngine, L = window.SudokuLevels, A = window.SudokuAnalysis;
  const { h, icon, pet, stars } = Island.ui;
  const { T, UNIT, TECH, PRAISE_DRILL, PRAISE_PUZZLE, SHOUT } = window.SudokuLines;
  // 地图上展示的三枚技巧徽章（两种激光合在一起算）
  const BADGES = [
    { name: '最后一格', keys: ['last'], tip: '只剩一个空格，缺谁就填谁' },
    { name: '数字激光', keys: ['laserBox', 'laserLine'], tip: '用激光挡住别的格子，找到唯一的家' },
    { name: '小侦探', keys: ['detective'], tip: '查一查谁来过了，剩下的就是答案' },
  ];
  const MEDALS = [[80, '金牌'], [30, '银牌'], [10, '铜牌']];

  // ---------- 存档小工具 ----------
  const init = d => { d.levels = d.levels || {}; d.tech = d.tech || {}; d.daily = d.daily || {};
    d.best = d.best || {}; d.history = d.history || []; return d; };
  /** 毫秒 → 「1:05」 */
  const clock = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const stat = (d, t) => d.tech[t] || (d.tech[t] = { ok: 0, hint: 0, miss: 0 });
  const doneCount = d => L.all.filter(l => d.levels[l.id]).length;
  const nextLevel = d => L.all.find(l => !d.levels[l.id]);
  const isOpen = (d, i) => Island.store.data.settings.unlockAll || i === 0 || !!d.levels[L.all[i].id] || !!d.levels[L.all[i - 1].id];
  const badgeCount = (d, b) => b.keys.reduce((s, k) => s + (d.tech[k] ? d.tech[k].ok : 0), 0);

  // ---------- 棋盘 ----------
  function Board(size, onTap) {
    const geo = E.geometry(size);
    const NS = 'http://www.w3.org/2000/svg';
    const cells = geo.cells.map(({ r, c, b }, i) => h('button.cell', {
      class: [(Math.floor(r / geo.bh) + Math.floor(c / geo.bw)) % 2 ? 'alt' : '',
        c % geo.bw === 0 && c ? 'bl' : '', r % geo.bh === 0 && r ? 'bt' : ''].join(' '),
      onclick: () => onTap(i),
    }));
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${size * 10} ${size * 10}`);
    svg.setAttribute('class', 'beams'); svg.setAttribute('aria-hidden', 'true');
    const el = h('div.board', { style: `--n:${size}`, role: 'group', 'aria-label': '数独棋盘' }, cells, svg);

    return {
      el, geo, cells,
      /** given: 原题就有的格子 */
      draw(grid, given) {
        cells.forEach((c, i) => {
          c.textContent = grid[i] || '';
          c.classList.toggle('mine', !!grid[i] && !given[i]);
          const p = geo.cells[i];
          c.setAttribute('aria-label', `第${p.r + 1}横排第${p.c + 1}格，${grid[i] || '空'}`);
        });
      },
      /** 标记：light 亮起的格子、target 主角格、cross 被挡住、ghost 浅色答案、same 相同数字、bad 冲突、beams 激光 */
      mark({ light = [], target = -1, cross = [], ghost = 0, same = [], bad = [], beams = [] } = {}) {
        cells.forEach((c, i) => {
          c.classList.toggle('light', light.includes(i));
          c.classList.toggle('target', i === target);
          c.classList.toggle('cross', cross.includes(i));
          c.classList.toggle('same', same.includes(i));
          c.classList.toggle('bad', bad.includes(i));
          c.classList.remove('try');
          if (i === target && ghost) c.dataset.ghost = ghost; else delete c.dataset.ghost;
        });
        svg.replaceChildren();
        for (const { from, dir } of beams) {
          const { r, c, b } = geo.cells[from], m = size * 10, x = c * 10 + 5, y = r * 10 + 5;
          const add = (tag, at) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); svg.append(n); };
          if (dir === 'row') add('line', { x1: 1, y1: y, x2: m - 1, y2: y });
          else if (dir === 'col') add('line', { x1: x, y1: 1, x2: x, y2: m - 1 });
          else { const f = geo.cells[geo.boxes[b].cells[0]]; add('rect', { x: f.c * 10 + 1, y: f.r * 10 + 1, width: geo.bw * 10 - 2, height: geo.bh * 10 - 2, rx: 2 }); }
          add('circle', { cx: x, cy: y, r: 4.4 });
        }
      },
      /** 填错时：数字晃一晃就离开，不留在棋盘上 */
      shake(i, d) {
        const c = cells[i];
        c.textContent = d; c.classList.add('try');
        setTimeout(() => { if (c.classList.contains('try')) { c.classList.remove('try'); c.textContent = ''; } }, 900);
      },
      pop(list) {
        list.forEach((i, k) => {
          cells[i].classList.remove('pop'); void cells[i].offsetWidth;
          cells[i].style.animationDelay = k * 40 + 'ms'; cells[i].classList.add('pop');
        });
      },
    };
  }

  // ---------- 讲解：演示、提示、答错两次后的帮助，都用同一套画面 ----------
  const list = a => a.join('、');

  function explain(geo, grid, step) {
    const { cell, digit, unit, tech } = step, n = geo.n;
    if (tech === 'last') {
      const have = unit.cells.map(i => grid[i]).filter(Boolean).sort();
      return [
        { say: T.lastLook(unit.type), mark: { light: unit.cells, target: cell } },
        { say: T.lastWho(have, n), mark: { light: unit.cells, target: cell } },
        { say: T.lastAnswer(digit), mark: { light: unit.cells, target: cell, ghost: digit } },
      ];
    }
    if (tech === 'detective') {
      const frames = [{ say: T.detLook(), mark: { target: cell } }];
      const p = geo.cells[cell], seen = new Set();
      for (const u of [geo.rows[p.r], geo.cols[p.c], geo.boxes[p.b]]) {
        const fresh = [...new Set(u.cells.map(i => grid[i]).filter(d => d && !seen.has(d)))].sort();
        if (!fresh.length) continue;
        fresh.forEach(d => seen.add(d));
        frames.push({ say: `${UNIT[u.type]}里${frames.length > 1 ? '还' : ''}有 ${list(fresh)}，${fresh.length > 1 ? '它们' : '它'}不能再来了。`,
          voice: fresh.length > 1 ? T.detMany(u.type) : T.detOne(u.type, fresh[0]),
          mark: { light: u.cells, target: cell, same: u.cells.filter(i => fresh.includes(grid[i])) } });
      }
      frames.push({ say: T.detAnswer(digit, n), mark: { target: cell, ghost: digit } });
      return frames;
    }
    const { beams, crossed } = E.lasersFor(geo, grid, step);
    return [
      { say: T.laserLook(unit.type, digit), mark: { light: unit.cells } },
      { say: T.laserBeam(digit), mark: { light: unit.cells, beams, cross: crossed }, sfx: 'laser' },
      { say: T.laserAnswer(digit), mark: { light: unit.cells, beams, cross: crossed, target: cell, ghost: digit } },
    ];
  }

  /** 每种技巧第一次出现时的开场白 */
  function opening(lv) {
    if (lv.tech === 'last') return lv.unit ? T.openUnit(lv.unit, lv.size) : T.openBig(lv.size);
    if (lv.tech === 'laserBox') return T.openLaser();
    if (lv.tech === 'laserLine') return T.openLine();
    return T.openDetective();
  }

  // ---------- 游玩页的公共部分：左边棋盘，右边伙伴说话和按键 ----------
  function stage(root, api, lv, back) {
    const st = { alive: true, combo: 0, points: 0, miss: 0, hints: 0, timers: [] };
    const face = h('div.face'), text = h('p', { 'aria-live': 'polite' }), acts = h('div.acts'), pad = h('div.pad'), boardBox = h('div.board-box'), dots = h('div.dots');
    let said = '';
    root.append(api.topbar(lv.name, back),
      h('main.play', { class: 'size-' + lv.size }, boardBox,
        h('section.coach', null, face,
          h('div.bubble', null, dots, text, h('button.speak', { 'aria-label': '再听一遍', onclick: () => Island.say(said, true) }, icon('voice')))),
        h('section.controls', null, acts, pad)));
    Object.assign(st, {
      boardBox, acts, pad, dots,
      /** quiet 不自动朗读；voice 是念出来的话，和屏幕上的字不同时才传 */
      talk(msg, mood = 'ok', { quiet, voice } = {}) {
        said = voice || msg; text.textContent = msg;
        face.replaceChildren(pet(Island.store.data.buddy, mood));
        if (!quiet) Island.say(said);
      },
      later(fn, ms) { st.timers.push(setTimeout(() => st.alive && fn(), ms)); },
      /** 答对加分：独立完成 10 分，看过提示 5 分，用上技巧再加 5 分，每连对 5 次再加 10 分 */
      reward(tech, helped) {
        let n = helped ? 5 : 10;
        if (!helped) { st.combo++; if (tech && tech !== 'last') n += 5; if (st.combo % 5 === 0) n += 10; }
        else st.combo = 0;
        st.points += n; Island.addPoints(n, helped ? '看提示后答对' : '答对');
        Island.sfx('right', st.combo);
        return n;
      },
      close() { st.alive = false; st.timers.forEach(clearTimeout); },
    });
    api.setPlaying(true);
    return st;
  }

  function numberPad(size, onPick) {
    const keys = Array.from({ length: size }, (_, i) => h('button.key', { onclick: () => onPick(i + 1) }, i + 1));
    return { el: h('div.keys', { style: `--k:${size === 9 ? 5 : size === 6 ? 3 : 4}` }, keys), keys };
  }

  /** 过关结算 */
  function settle(api, st, lv, n, lines, { say = [], review } = {}) {
    const d = api.data, first = !d.levels[lv.id];
    let bonus = 20 + n * 10;
    if (lv.daily) bonus += d.daily[lv.daily].done ? 0 : 50;
    else if (!lv.free && first) bonus += lv.boss ? 100 : 50;
    if (lv.daily) d.daily[lv.daily].done = true;
    else if (!lv.free) d.levels[lv.id] = { stars: Math.max(n, first ? 0 : d.levels[lv.id].stars) };
    delete d.saved;
    st.points += bonus; Island.addPoints(bonus, lv.daily ? '完成今日一题' : lv.free ? '完成自由练习' : '过关');
    api.setPlaying(false);
    const idx = L.all.findIndex(l => l.id === lv.id), next = idx >= 0 && L.all[idx + 1];
    Island.finish({
      title: lv.boss ? T.boss(lv.world.name) : n === 3 ? T.perfect() : T.done(),
      stars: n, points: st.points, lines, say,
      actions: [
        review && { label: '看小妙招', run: review },
        next && { label: '下一关', main: true, run: () => api.go('level/' + next.id) },
        { label: '再玩一次', main: !next && !lv.daily, run: Island.refresh },
        { label: '回地图', main: !!lv.daily, run: () => api.go('') },
      ].filter(Boolean),
    });
  }

  // ---------- 讲解 + 单招练习 ----------
  function runDrill(root, api, lv) {
    const st = stage(root, api, lv, api.base);
    const byCell = lv.tech.startsWith('laser'); // 激光类：给数字找格子；其他：给格子找数字
    let q, board, asked = 0, misses = 0, helped = false, locked = true;

    const load = () => {
      q = E.makeDrill(lv);
      board = Board(lv.size, tapCell);
      board.draw(q.grid, q.grid);
      st.boardBox.replaceChildren(board.el);
    };
    const showDots = () => st.dots.replaceChildren(...Array.from({ length: lv.count }, (_, i) => h('i', { class: i < asked ? 'on' : '' })));

    /** 逐帧播放讲解，最后一帧的按钮由 done 决定 */
    function play(frames, lastLabel, done) {
      locked = true; let k = 0;
      st.pad.replaceChildren();
      const show = () => {
        const f = frames[k], end = k === frames.length - 1;
        board.mark(f.mark); st.talk(f.say, end ? 'happy' : 'think', { voice: f.voice });
        if (f.sfx) Island.sfx(f.sfx);
        st.acts.replaceChildren(h('button.btn', { onclick: () => { Island.sfx('tap'); if (end) done(); else { k++; show(); } } }, end ? lastLabel : '然后呢？'));
      };
      show();
    }

    function ask() {
      locked = false;
      const { step } = q, cells = step.unit ? step.unit.cells : [];
      board.mark(byCell ? { light: cells } : { light: cells, target: step.cell });
      st.acts.replaceChildren(h('button.btn.plain', { onclick: help }, icon('bulb'), '帮帮我'));
      if (byCell) {
        st.pad.replaceChildren(h('div.guest', null, h('b', null, step.digit), h('span', null, '点一个格子，送它回家')));
        st.talk(T.askCell(step.digit));
      } else {
        st.pad.replaceChildren(numberPad(lv.size, answerDigit).el);
        st.talk(step.tech === 'last' ? T.askUnit(step.unit.type) : T.askDetective());
      }
    }
    function help() {
      helped = true; st.hints++; stat(api.data, lv.tech).hint++; api.save();
      play(explain(board.geo, q.grid, q.step), '我来填', ask);
    }
    function wrong(cell, digit) {
      misses++; st.miss++; st.combo = 0;
      stat(api.data, lv.tech).miss++; api.save();
      Island.sfx('wrong');
      const bad = E.conflicts(board.geo, q.grid, cell, digit);
      board.mark({ light: q.step.unit ? q.step.unit.cells : [], target: byCell ? -1 : cell, bad });
      board.shake(cell, digit);
      if (misses === 2) { locked = true; st.talk(T.together(), 'think'); st.later(help, 1500); return; }
      st.talk(whyNot(board.geo, cell, digit, bad), 'think');
    }
    function right() {
      locked = true;
      const { cell, digit, tech, unit } = q.step;
      q.grid[cell] = digit;
      const given = q.grid.slice(); given[cell] = 0;
      board.mark(); board.draw(q.grid, given); board.pop(unit ? unit.cells : [cell]);
      const n = st.reward(tech, helped);
      if (!helped) { stat(api.data, tech).ok++; api.save(); }
      const praise = helped ? T.learned() : pick(PRAISE_DRILL);
      st.talk(`${praise}加 ${n} 分`, 'happy', { voice: praise });
      st.acts.replaceChildren(); asked++; showDots();
      st.later(() => {
        if (asked < lv.count) { misses = 0; helped = false; load(); ask(); return; }
        const slips = st.miss + st.hints;
        settle(api, st, lv, slips <= 1 ? 3 : slips <= 4 ? 2 : 1, [`你练了 ${lv.count} 次「${TECH[lv.tech]}」`]);
      }, 1500);
    }
    function answerDigit(d) { if (!locked) d === q.step.digit ? right() : wrong(q.step.cell, d); }
    function tapCell(i) {
      if (locked || !byCell) return;
      if (i === q.step.cell) right();
      else if (q.grid[i]) st.talk(T.taken(), 'think');
      else if (!q.step.unit.cells.includes(i)) st.talk(T.outside(), 'think');
      else wrong(i, q.step.digit);
    }

    load(); showDots();
    if (lv.type === 'lesson') {
      const u = q.step.unit;
      play([{ say: opening(lv), mark: u && lv.tech === 'last' ? { light: u.cells } : {} }, ...explain(board.geo, q.grid, q.step)], '我来试试', () => { load(); ask(); });
    } else ask();
    const onKey = e => { const d = Number(e.key); if (d >= 1 && d <= lv.size && !byCell && !document.querySelector('.modal')) answerDigit(d); };
    document.addEventListener('keydown', onKey);
    return () => { st.close(); document.removeEventListener('keydown', onKey); };
  }

  const pick = a => a[Math.floor(Math.random() * a.length)];

  /** 用孩子的话说明为什么不能填 */
  function whyNot(geo, cell, digit, bad) {
    if (!bad.length) return T.notHere(digit);
    const a = geo.cells[cell], b = geo.cells[bad[0]];
    return T.clash(a.r === b.r ? 'row' : a.c === b.c ? 'col' : 'box', digit);
  }

  // ---------- 完整的一题 ----------
  function runPuzzle(root, api, lv, seed) {
    const st = stage(root, api, lv, api.base), d = api.data, key = lv.daily ? 'daily-' + lv.daily : lv.id;
    let s = d.saved && d.saved.key === key ? d.saved : null;
    const resumed = !!s;
    if (!s) {
      const p = E.makePuzzle({ ...lv, rng: seed ? E.rngFrom(seed) : Math.random });
      // 每填一格都会存，刷新或中途退出后能接着做
      s = { key, puzzle: p.puzzle, solution: p.solution, grid: p.puzzle.slice(), miss: 0, hints: 0, points: 0, used: {}, helped: [], ms: 0, log: [] };
    }
    s.ms = s.ms || 0; s.log = s.log || []; // 旧存档没有这两项
    st.points = s.points;
    let sel = -1, hint = null, over = false, burst = 0, lastRight = -Infinity, lastEntry = s.ms;
    const board = Board(lv.size, tap), geo = board.geo, pad = numberPad(lv.size, put);
    const hintBtn = h('button.btn.plain', { onclick: showHint }), hintText = h('span', null, '提示');
    hintBtn.append(icon('bulb'), hintText);
    st.boardBox.replaceChildren(board.el);
    st.acts.replaceChildren(hintBtn); st.pad.replaceChildren(pad.el);

    // 计时：只算页面亮着的时间，切出去会暂停。自由练习才显示，闯关时只记给家长看
    const left = h('span'), timer = h('span.timer', { role: 'timer', 'aria-label': '用时' });
    const fuseBar = h('i'), fuseText = h('b'), fuseSec = h('b'), fuse = h('div.fuse', { 'aria-hidden': 'true' }, fuseBar, fuseText, fuseSec);
    st.dots.replaceChildren(left, ...(lv.free ? [timer] : []));
    if (lv.free) { st.boardBox.append(fuse); st.boardBox.parentElement.classList.add('has-fuse'); }
    let tickAt = performance.now();
    const showTime = () => { const t = clock(s.ms); if (timer.textContent !== t) timer.textContent = t; };
    function tick() {
      const now = performance.now(), dt = now - tickAt; tickAt = now;
      if (!over && !document.hidden && dt < 3000) s.ms += dt; // 间隔太长说明设备睡着了
      showTime();
      if (lv.free) drawFuse(now);
    }
    /** 记一步，供策略分析使用 */
    function logEntry(c, v, helped) { tick(); s.log.push({ c, v, t: Math.round(s.ms - lastEntry), h: helped }); lastEntry = s.ms; }
    /** 连击倒计时条：走完之前再答对一格就能连上。和连击判定用同一个时钟，看到的就是准的 */
    let fuseOn = false;
    function drawFuse(now) {
      const left = fuseOn ? Math.max(0, 1 - (now - lastRight) / (lv.burst * 1000)) : 0;
      if (!left) fuseOn = false;
      fuse.className = 'fuse' + (!left ? ' idle' : left > 0.6 ? '' : left > 0.3 ? ' mid' : ' low');
      fuseBar.style.transform = `scaleX(${left})`;
      const text = !left ? '答对一格，开始连击' : burst >= 2 ? `${burst} 连击！接着来` : '快找下一格';
      if (fuseText.textContent !== text) fuseText.textContent = text;
      fuseSec.textContent = left ? Math.ceil(left * lv.burst) + ' 秒' : '';
    }
    const lightFuse = on => { fuseOn = on; if (lv.free) drawFuse(performance.now()); };

    showTime(); lightFuse(false);
    const ticking = setInterval(tick, 100);

    const persist = () => { s.points = st.points; d.saved = s; api.save(); };
    function draw() {
      board.draw(s.grid, s.puzzle);
      pad.keys.forEach((k, i) => { k.disabled = s.grid.filter(v => v === i + 1).length === lv.size; });
      const n = s.grid.filter(v => !v).length;
      left.textContent = n ? `还剩 ${n} 格` : '';
    }
    const clearHint = () => { hint = null; hintBtn.disabled = false; hintText.textContent = '提示'; };

    function tap(i) {
      if (over) return;
      Island.sfx('tap');
      if (hint && i === hint.step.cell) { sel = i; board.mark({ ...hint.frames[hint.k].mark, target: i }); return; } // 点的正是提示的格子，保留讲解画面
      clearHint();
      if (s.grid[i]) { // 点已有的数字：相同的数字都亮起来，方便找激光
        sel = -1;
        board.mark({ same: s.grid.flatMap((v, k) => v === s.grid[i] ? [k] : []) });
      } else { sel = i; board.mark({ target: i }); }
    }

    function put(v) {
      if (over) return;
      if (sel < 0) { st.talk(T.pickFirst()); return; }
      const cell = sel, step = E.classify(geo, s.grid, cell, s.solution[cell], lv.techs);
      const helped = s.helped.includes(cell), tech = step && step.tech;
      logEntry(cell, v, helped);
      if (v !== s.solution[cell]) {
        lightFuse(false);
        st.miss++; s.miss++; st.combo = 0; burst = 0;
        if (step) stat(d, step.tech).miss++;
        persist(); clearHint(); Island.sfx('wrong');
        const bad = E.conflicts(geo, s.grid, cell, v);
        board.mark({ target: cell, bad }); board.shake(cell, v);
        st.talk(whyNot(geo, cell, v, bad), 'think');
        return;
      }
      s.grid[cell] = v; sel = -1; clearHint();
      const n = st.reward(tech, helped);
      if (tech && !helped) { stat(d, tech).ok++; s.used[TECH[tech]] = (s.used[TECH[tech]] || 0) + 1; }
      persist(); board.mark(); draw();
      const full = geo.units.filter(u => u.cells.includes(cell) && u.cells.every(i => s.grid[i]));
      board.pop([...new Set([cell, ...full.flatMap(u => u.cells)])]);
      const hit = lv.free ? countBurst(helped) : 0;
      if (hit >= 2) showBurst(hit);
      if (s.grid.every(Boolean)) { finish(hit >= 2); return; }
      const combo = !helped && st.combo % 5 === 0;
      const praise = combo ? T.combo(st.combo) : helped ? T.helped() : tech && tech !== 'last' ? T.used(tech) : pick(PRAISE_PUZZLE);
      st.talk(`${praise}加 ${n} 分`, 'happy', { voice: praise, quiet: hit >= 2 || !combo && (!tech || tech === 'last') });
    }

    /** 自由练习的连击数。看过提示的格子不算，还会断开连击 */
    function countBurst(helped) {
      const now = performance.now();
      burst = helped ? 0 : now - lastRight <= lv.burst * 1000 ? burst + 1 : 1;
      lastRight = now;
      lightFuse(!helped);
      return burst;
    }
    /** 连击动画：盖在棋盘上但不挡点击，一秒多就消失，不耽误接着填 */
    function showBurst(k) {
      const lv5 = Math.min(k, 5);
      st.boardBox.querySelectorAll('.burst').forEach(e => e.remove());
      const el = h('div.burst', { class: 'b' + lv5, 'aria-hidden': 'true' },
        h('span.rays'), h('div.burst-text', null, h('b', null, k), h('span', null, '连击')),
        Array.from({ length: lv5 * 4 }, (_, i) => h('i', { style: `--a:${i * 360 / (lv5 * 4)}deg` }, icon('star'))));
      st.boardBox.append(el);
      board.el.classList.remove('quake');
      if (k >= 4) { void board.el.offsetWidth; board.el.classList.add('quake'); }
      st.later(() => el.remove(), 1300);
      Island.sfx('burst', lv5);
      Island.say(SHOUT[Math.min(k, 6)]);
    }

    /** 提示分几步给：先指方向，再讲道理，最后才说答案 */
    function showHint() {
      if (over) return;
      lightFuse(false);
      if (!hint) {
        const step = E.nextStep(geo, s.grid, lv.techs) || E.nextStep(geo, s.grid);
        hint = { step, frames: explain(geo, s.grid, step), k: 0 };
        if (!s.helped.includes(step.cell)) { s.helped.push(step.cell); s.hints++; stat(d, step.tech).hint++; persist(); }
      } else hint.k++;
      const f = hint.frames[hint.k], end = hint.k === hint.frames.length - 1;
      sel = f.mark.target >= 0 ? f.mark.target : -1;
      board.mark(f.mark); st.talk(f.say, end ? 'happy' : 'think', { voice: f.voice });
      if (f.sfx) Island.sfx(f.sfx);
      hintText.textContent = end ? '填上它吧' : '再说一点'; hintBtn.disabled = end;
    }

    /** shouting：最后一格刚好打出连击，等播报说完再结算 */
    function finish(shouting) {
      tick(); over = true; lightFuse(false); if (!shouting) Island.hush();
      const limit = Math.floor(lv.size / 2);
      const n = 1 + (s.miss <= limit ? 1 : 0) + (s.hints <= limit ? 1 : 0);
      const used = Object.entries(s.used).map(([k, v]) => `「${k}」${v} 次`);
      st.talk(T.full(), 'happy', { quiet: true });
      board.pop([...s.grid.keys()]);
      hintBtn.disabled = true; pad.keys.forEach(k => { k.disabled = true; });
      const lines = used.length ? ['你自己用了 ' + used.join('，')] : [], say = [];
      if (lv.free) {
        const old = d.best[lv.id], fast = !s.hints && (!old || s.ms < old); // 没看提示才算纪录
        if (fast) d.best[lv.id] = Math.round(s.ms);
        if (fast && old) say.push(T.record());
        lines.unshift(h('p.time-line', null, `用时 ${clock(s.ms)}`, h('small', null, fast ? (old ? `新纪录！原来是 ${clock(old)}` : '第一个纪录！') : old ? `最快 ${clock(old)}` : '不看提示做完，就能留下纪录')));
      }
      // 中途升级过的旧存档步骤不全，就不分析了
      const whole = s.log.filter(m => m.v === s.solution[m.c]).length === s.puzzle.filter(v => !v).length;
      const a = whole ? A.analyze({ size: lv.size, puzzle: s.puzzle, solution: s.solution, log: s.log }) : null;
      if (a) {
        const good = T['good' + a.good](), tip = T['tip' + a.tip]();
        say.push(good, tip);
        lines.push(h('div.review', null, h('p', null, good), h('p.tip', null, icon('bulb'), tip)));
        if (!s.counted) d.history.push({ day: Island.store.dayKey(), name: lv.free || lv.daily ? lv.name : `${lv.world.name} · ${lv.name}`, ms: Math.round(s.ms), miss: s.miss, hints: s.hints,
          order: a.order, tip: a.tip, time: a.time, slow: a.slow && { ms: a.slow.ms, tech: a.slow.tech } });
        d.history = d.history.slice(-40);
        s.counted = true; persist(); // 结算前刷新页面，也不会重复记录
      }
      st.later(() => settle(api, st, lv, n, lines, { say, review: a && a.moment && (() => review(a.moment)) }), shouting ? 2300 : 1100);
    }

    /** 回到刚才值得看的那一步，用讲解动画演示一遍 */
    function review({ grid, step }) {
      board.draw(grid, s.puzzle);
      left.textContent = '小妙招'; timer.remove(); fuse.remove();
      const frames = [{ say: T.review(), mark: {} }, ...explain(geo, grid, step)];
      let k = 0;
      st.pad.replaceChildren();
      const show = () => {
        const f = frames[k], end = k === frames.length - 1;
        board.mark(f.mark); st.talk(f.say, end ? 'happy' : 'think', { voice: f.voice });
        if (f.sfx) Island.sfx(f.sfx);
        st.acts.replaceChildren(...(end
          ? [h('button.btn', { onclick: Island.refresh }, '再玩一次'), h('button.btn.plain', { onclick: () => api.go('') }, '回地图')]
          : [h('button.btn', { onclick: () => { Island.sfx('tap'); k++; show(); } }, '然后呢？')]));
      };
      show();
    }

    function onKey(e) {
      if (over || document.querySelector('.modal')) return;
      const v = Number(e.key), n = lv.size;
      if (v >= 1 && v <= n) { put(v); return; }
      const move = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!move) return;
      e.preventDefault();
      const cur = board.cells.indexOf(document.activeElement), from = cur < 0 ? (sel < 0 ? 0 : sel) : cur, to = from + move;
      if (to < 0 || to >= n * n || (Math.abs(move) === 1 && Math.floor(to / n) !== Math.floor(from / n))) return;
      board.cells[to].focus(); tap(to);
    }
    document.addEventListener('keydown', onKey);

    draw();
    // 正好在填完最后一格、结算之前刷新过
    if (s.grid.every(Boolean)) finish();
    else st.talk(resumed ? T.resume() : T.puzzle(lv.size));
    return () => { if (!over && s.log.length) { tick(); persist(); } clearInterval(ticking); st.close(); document.removeEventListener('keydown', onKey); };
  }

  // ---------- 关卡地图 ----------
  function map(root, api) {
    const d = api.data, cur = nextLevel(d);
    const main = h('main.map');
    const today = Island.store.dayKey(), daily = d.daily[today];

    function world(w) {
      const cols = window.innerWidth < 640 ? 4 : w.levels.length, rows = Math.ceil(w.levels.length / cols);
      const pts = w.levels.map((l, i) => {
        const r = Math.floor(i / cols), k = i % cols, c = r % 2 ? cols - 1 - k : k; // 蛇形排列
        return { x: (c + 0.5) / cols * 100, y: (r + (c % 2 ? 0.34 : 0.6)) / rows * 100 };
      });
      const got = w.levels.reduce((s, l) => s + (d.levels[l.id] ? d.levels[l.id].stars : 0), 0);
      return h('section.world', { style: `--c:${w.color}` },
        h('header', null, h('h2', null, w.name), h('span', null, w.goal), h('b.world-stars', null, icon('star'), `${got}/${w.levels.length * 3}`)),
        h('div.trail', { style: `height:${rows * 144}px` },
          h('span', { html: `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(p => p.x + ',' + p.y).join(' ')}"/></svg>` }),
          w.levels.map((l, i) => {
            const idx = L.all.indexOf(l), open = isOpen(d, idx), rec = d.levels[l.id];
            return h('button.node', {
              class: [rec ? 'done' : '', l === cur ? 'cur' : '', l.boss ? 'boss' : ''].join(' '), disabled: !open,
              style: `left:${pts[i].x}%;top:${pts[i].y}%`, 'aria-label': `第${i + 1}关 ${l.name}${open ? '' : '，还没解锁'}`,
              onclick: () => api.go('level/' + l.id),
            }, h('span.disc', null, !open ? icon('lock') : l.boss ? icon('flag') : i + 1), h('span.node-name', null, l.name), rec && stars(rec.stars));
          })));
    }

    const freeRow = [4, 6, 9].map((n, i) => h('div.free-row', null, h('b', null, ['四宫', '六宫', '九宫'][i]),
      [1, 2, 3].map(k => h('button.btn.plain', { onclick: () => api.go(`free/free-${n}-${k}`) }, ['轻松', '普通', '挑战'][k - 1],
        d.best[`free-${n}-${k}`] && h('small', null, '最快 ' + clock(d.best[`free-${n}-${k}`]))))));

    const draw = () => main.replaceChildren(
      h('div.map-top', null,
        h('button.btn.big', { onclick: () => cur ? api.go('level/' + cur.id) : api.go('daily') }, cur ? `${doneCount(d) ? '继续闯关' : '开始闯关'}：${cur.name}` : '全部通关啦！做今日一题'),
        h('button.btn.big.plain', { onclick: () => api.go('daily') }, daily && daily.done ? '今日一题：已完成' : '今日一题：多得 50 分')),
      ...L.worlds.map(world),
      h('div.map-foot', null,
        h('section.panel', null, h('h2', null, '我的本领'), BADGES.map(b => {
          const n = badgeCount(d, b), medal = MEDALS.find(m => n >= m[0]), next = [...MEDALS].reverse().find(m => n < m[0]);
          return h('div.badge', { class: medal ? 'm' + medal[0] : '' }, h('span.medal', null, icon('star')),
            h('div', null, h('b', null, b.name + (medal ? ` · ${medal[1]}` : '')), h('span', null, b.tip), h('small', null, next ? `自己用对 ${n} 次，满 ${next[0]} 次得${next[1]}` : `自己用对 ${n} 次`)));
        })),
        h('section.panel', null, h('h2', null, '自由练习'), h('p', null, '不想闯关的时候，随便挑一题玩。'), freeRow,
          h('small', null, `连着答对就有连击！间隔：轻松 ${L.BURST[0]} 秒，普通 ${L.BURST[1]} 秒，挑战 ${L.BURST[2]} 秒`))));
    draw();
    root.append(api.topbar('数独', ''), main);
    const now = main.querySelector('.node.cur');
    if (now && doneCount(d) > 5) now.scrollIntoView({ block: 'center' });
    let narrow = window.innerWidth < 640;
    const onResize = () => { if (narrow !== (window.innerWidth < 640)) { narrow = !narrow; draw(); } };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }

  // ---------- 今日一题：同一天题目固定，难度跟着孩子的进度走 ----------
  function dailyLevel(d) {
    const day = Island.store.dayKey();
    if (!d.daily[day]) {
      const passed = L.all.filter(l => l.type === 'puzzle' && d.levels[l.id]).pop();
      d.daily[day] = { from: (passed || L.all[3]).id, done: false };
    }
    const base = L.all.find(l => l.id === d.daily[day].from) || L.all[3];
    return { size: base.size, blanks: base.blanks, techs: base.techs, need: base.need, id: 'daily', name: '今日一题', type: 'puzzle', daily: day };
  }

  // ---------- 家长页里的学习情况 ----------
  function report(d) {
    init(d);
    const advice = s => {
      const all = s.ok + s.hint + s.miss;
      if (all < 5) return '练得还少，先多玩几关';
      const rate = s.ok / all;
      return rate >= 0.8 ? '掌握得不错' : rate >= 0.5 ? '正在学会，继续练' : '建议陪着重玩一次讲解关';
    };
    // 平均每格想多久：来自最近 40 道整题
    const think = k => {
      const t = d.history.reduce((a, x) => { const v = x.time[k]; return v ? { n: a.n + v.n, ms: a.ms + v.ms } : a; }, { n: 0, ms: 0 });
      return t.n ? `${Math.round(t.ms / t.n / 1000)} 秒` : '—';
    };
    const rows = [['last', '最后一格', '唯一空格'], ['laserBox', '数字激光（看小房子）', '宫内排除法'], ['laserLine', '数字激光（看一排）', '行列排除法'], ['detective', '小侦探', '唯一余数法']];
    return h('div', null,
      h('p', null, `闯过 ${doneCount(d)} / ${L.all.length} 关，完成今日一题 ${Object.values(d.daily).filter(x => x.done).length} 天。`),
      h('div.scroll', null, h('table', null,
        h('thead', null, h('tr', null, ['技巧', '自己做对', '用了提示', '填错', '平均想多久', '建议'].map(t => h('th', null, t)))),
        h('tbody', null, rows.map(([k, kid, real]) => { const s = d.tech[k] || { ok: 0, hint: 0, miss: 0 };
          return h('tr', null, h('td', null, h('b', null, kid), h('br'), h('small', null, real)), h('td', null, s.ok), h('td', null, s.hint), h('td', null, s.miss), h('td', null, think(k)), h('td', null, advice(s))); })))),
      strategy(d),
      h('p', null, '陪练小建议：孩子卡住时，先问「哪一排快填满了？」，别急着说答案。填对后请孩子讲讲「你是怎么知道的？」，讲得出来才是真会了。'));
  }

  /** 家长页：最近做题的策略，以及最该先练的一点 */
  function strategy(d) {
    const NAMES = { check: '填之前没看清已有的数字', guess: '没找到依据就填', order: '可以先做更容易的格子', stuck: '有一步卡了很久', none: '没有明显问题' };
    const ADVICE = {
      check: '孩子常填进横排、竖排或小房子里已经有的数字。可以约定：填之前用手指划一遍横排、竖排和小房子。',
      guess: '孩子有时没找到依据就填。填之前请问一句「你怎么知道是它？」，说不出来就再找找。',
      order: '孩子有时先去做难的格子，漏掉了旁边更容易的。每填完一格，可以提醒「看看哪里快填满了」。',
      stuck: '孩子有时盯着一个地方想很久。卡住时鼓励换个地方看看，不一定要做完眼前这格。',
      none: '最近做题的方法不错，可以试试更难一档的自由练习。',
    };
    const recent = d.history.slice(-10);
    if (!recent.length) return h('p', null, '做完一道整题后，这里会分析孩子的做题策略。');
    const count = {};
    recent.forEach(x => { count[x.tip] = (count[x.tip] || 0) + 1; });
    const issues = Object.entries(count).filter(([k]) => k !== 'none').sort((a, b) => b[1] - a[1]);
    // 十次里出现一次可能是偶然，两次以上才当作习惯来提
    const main = issues.length && issues[0][1] >= 2 ? issues[0][0] : issues.length ? null : 'none';
    return h('div.strategy', null,
      h('h3', null, '做题策略'),
      h('p', null, recent.length < 3 ? '题做得还少，先看看下面的记录，多做几题后结论会更准。' : main ? ADVICE[main] : '各种小问题都只偶尔出现，还看不出固定的习惯，继续观察。'),
      h('div.scroll', null, h('table', null,
        h('thead', null, h('tr', null, ['日期', '题目', '用时', '填错', '提示', '先易后难', '可以提升'].map(t => h('th', null, t)))),
        h('tbody', null, [...recent].reverse().map(x => h('tr', null, h('td', null, x.day.slice(5)), h('td', null, x.name), h('td', null, clock(x.ms)), h('td', null, x.miss), h('td', null, x.hints),
          h('td', null, x.order === null ? '—' : Math.round(x.order * 100) + '%'), h('td', null, NAMES[x.tip], x.slow && h('br'), x.slow && h('small', null, `最久一步 ${Math.round(x.slow.ms / 1000)} 秒`))))))),
      h('small', null, '「先易后难」是自己做对的格子里，选了当时最简单技巧的比例。分析只看得到孩子填了什么、用了多久，看不到怎么想的，仅供参考。'));
  }

  Island.registerGame({
    id: 'sudoku', name: '数独', color: '#38B2A3',
    art: () => h('span.mini', null, [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1].map(v => h('i', null, v || ''))),
    summary: d => { init(d); const n = doneCount(d); return n ? `闯过 ${n} / ${L.all.length} 关` : '学本领，解谜题'; },
    report,
    shouts: () => Object.values(SHOUT),
    lines: () => window.SudokuLines.all(L.worlds.map(w => w.name)),
    mount(root, api) {
      const d = init(api.data), [page, id] = api.path;
      if (page === 'daily') { const lv = dailyLevel(d); return runPuzzle(root, api, lv, lv.daily); }
      if (page === 'free' && L.free[id]) return runPuzzle(root, api, L.free[id]);
      const idx = page === 'level' ? L.all.findIndex(l => l.id === id) : -1;
      if (idx < 0 || !isOpen(d, idx)) return map(root, api);
      const lv = L.all[idx];
      return lv.type === 'puzzle' ? runPuzzle(root, api, lv) : runDrill(root, api, lv);
    },
  });
})(window.Island);
