/*
 * 数独里伙伴说的所有话。界面和录音工具共用这一份，保证「说得出的都录过」。
 * 改了台词以后，重新运行 tools/make-voice.sh 补录。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SudokuLines = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const UNIT = { row: '横排', col: '竖排', box: '小房子' };
  const TECH = { last: '最后一格', laserBox: '数字激光', laserLine: '数字激光', detective: '小侦探' };
  const PRAISE_DRILL = ['答对啦！', '就是它！', '真会观察！', '眼睛真亮！'];
  const PRAISE_PUZZLE = ['对啦！', '找得真准！', '就是它！'];

  // 自由练习的连击播报（用另一个更有气势的声音录）：第 2、3、4、5 连击，6 连击以上都用最后一句
  const SHOUT = { 2: '双连击！', 3: '三连击！漂亮！', 4: '四连击！太强了！', 5: '五连击！无人能挡！', 6: '超级连击！停不下来！' };

  const T = {
    // 讲解
    lastLook: u => `看亮亮的这个${UNIT[u]}，只剩一个空格啦。`,
    lastWho: (have, n) => `${have.join('、')} 都来了。1 到 ${n}，还差谁呢？`,
    lastAnswer: d => `还差 ${d}！${d} 住这里。`,
    detLook: () => '只看亮亮的这一格。谁能住进来呢？',
    // 数字组合太多录不完，几个数字一起出现时，念这句通用的（格子会亮起来）
    detMany: u => `看${UNIT[u]}，亮起来的数字，都不能再来了。`,
    detOne: (u, d) => `${UNIT[u]}里有 ${d}，它不能再来了。`,
    detAnswer: (d, n) => `1 到 ${n}，只剩 ${d} 没出现。${d} 住这里！`,
    laserLook: (u, d) => `亮亮的这个${UNIT[u]}里，还没有 ${d}。`,
    laserBeam: d => `别处的 ${d} 会发射激光！照到的格子，不能再住 ${d}。`,
    laserAnswer: d => `只有这一格没被照到。${d} 住这里！`,
    // 开场
    openUnit: (u, n) => `每个${UNIT[u]}里，1 到 ${n} 都要来，一个也不能少。`,
    openBig: n => `棋盘变大啦！现在每个横排、竖排、小房子里，都要住 1 到 ${n}。`,
    openLaser: () => '今天学一个新本领：数字激光！相同的数字，不能住在同一排。',
    openLine: () => '激光还能帮我们看一整排。来看看吧！',
    openDetective: () => '今天来当小侦探！查一查，谁已经来过了。',
    // 提问
    askCell: d => `${d} 应该住在亮亮的哪一格？`,
    askUnit: u => `这个${UNIT[u]}还差谁？点数字告诉我。`,
    askDetective: () => '查一查，这一格只能住谁？',
    // 回应
    together: () => '没关系，我们一起看看。',
    taken: () => '这里已经有人住啦，找一个空格子。',
    outside: () => '要在亮亮的地方找哦。',
    pickFirst: () => '先点一个空格子，再选数字。',
    clash: (u, d) => `看，这个${UNIT[u]}里已经有 ${d} 啦。再想一想！`,
    notHere: d => `${d} 不住这里。换个地方找找线索吧。`,
    learned: () => '学会啦！',
    helped: () => '对啦！',
    combo: k => k <= 50 ? `连对 ${k} 次！` : '连对好多次！',
    used: tech => `用上「${TECH[tech]}」啦！`,
    puzzle: n => `把空格填满。每个横排、竖排、小房子里，1 到 ${n} 都只来一次。`,
    resume: () => '欢迎回来！我们接着做。',
    full: () => '全部填好啦！',
    // 过关
    perfect: () => '太棒了，全部做对！',
    done: () => '你坚持做完了，真厉害！',
    record: () => '新纪录！比上次更快啦！',
    review: () => '我们回到刚才，再看看这里。',
    // 做完一题后的点评：一句夸奖，一条小妙招
    goodclean: () => '一次都没填错，真仔细！',
    goodorder: () => '你会先找容易的格子，真聪明！',
    goodskill: () => '难的本领也用上了，真厉害！',
    goodsteady: () => '你一直坚持到最后，真棒！',
    tipcheck: () => '填之前，先看看横排、竖排和小房子里，有没有一样的数字。',
    tipguess: () => '别着急猜，先找到证据再填。',
    tiporder: () => '下次先找最容易的格子，会更轻松。',
    tipstuck: () => '卡住的时候，换个地方看看，说不定有更容易的格子。',
    tipnone: () => '这次的方法很棒，继续保持！',
    boss: world => `${world}通关啦！`,
  };

  /** 列出全部可能说到的话，供录音和测试使用 */
  function all(worldNames) {
    const units = Object.keys(UNIT), sizes = [4, 6, 9], to = n => Array.from({ length: n }, (_, i) => i + 1);
    const out = [...PRAISE_DRILL, ...PRAISE_PUZZLE, T.combo(99), ...worldNames.map(T.boss)];
    for (const k of ['detLook', 'openLaser', 'openLine', 'openDetective', 'askDetective', 'together', 'taken', 'outside', 'pickFirst', 'learned', 'helped', 'resume', 'full', 'perfect', 'done', 'record', 'review', 'goodclean', 'goodorder', 'goodskill', 'goodsteady', 'tipcheck', 'tipguess', 'tiporder', 'tipstuck', 'tipnone']) out.push(T[k]());
    for (let k = 5; k <= 50; k += 5) out.push(T.combo(k));
    for (const t in TECH) out.push(T.used(t));
    for (const u of units) {
      out.push(T.lastLook(u), T.detMany(u), T.openUnit(u, 4), T.askUnit(u));
      for (const d of to(9)) out.push(T.detOne(u, d), T.laserLook(u, d), T.clash(u, d));
    }
    for (const d of to(9)) out.push(T.lastAnswer(d), T.laserBeam(d), T.laserAnswer(d), T.askCell(d), T.notHere(d));
    for (const n of sizes) {
      out.push(T.puzzle(n), T.openBig(n));
      for (const d of to(n)) out.push(T.lastWho(to(n).filter(x => x !== d), n), T.detAnswer(d, n));
    }
    return [...new Set(out)];
  }
  return { T, UNIT, TECH, PRAISE_DRILL, PRAISE_PUZZLE, SHOUT, all };
});
