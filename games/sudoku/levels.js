/*
 * 关卡表。想加关、调难度，只改这个文件就行。
 *
 * type:  lesson 先演示再练 | drill 只练一招 | puzzle 完整的一题
 * tech:  last 最后一格 | laserBox 宫内排除 | laserLine 行列排除 | detective 唯一余数
 * techs: 这一题允许用到的技巧（排前面的优先），need 表示至少用到几次
 * boss:  true 为守关大题，奖励更多
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SudokuLevels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LAST = ['last'];
  const LASER = ['last', 'laserBox'];
  const DETECT = ['last', 'detective', 'laserBox'];
  const LINE = ['last', 'laserBox', 'laserLine'];
  const ALL = ['last', 'laserBox', 'laserLine', 'detective'];

  const worlds = [
    {
      id: 'w1', name: '数字小镇', goal: '学会「最后一格」', color: '#7CC66B',
      levels: [
        { name: '横着看', type: 'lesson', size: 4, tech: 'last', unit: 'row', blanks: 5, count: 3 },
        { name: '竖着看', type: 'lesson', size: 4, tech: 'last', unit: 'col', blanks: 5, count: 3 },
        { name: '看房子', type: 'lesson', size: 4, tech: 'last', unit: 'box', blanks: 5, count: 3 },
        { name: '小试身手', type: 'puzzle', size: 4, blanks: 4, techs: LAST },
        { name: '再来一题', type: 'puzzle', size: 4, blanks: 6, techs: LAST },
        { name: '小镇大门', type: 'puzzle', size: 4, blanks: 7, techs: LAST, boss: true },
      ],
    },
    {
      id: 'w2', name: '激光森林', goal: '学会「数字激光」', color: '#38B2A3',
      levels: [
        { name: '激光眼', type: 'lesson', size: 4, tech: 'laserBox', blanks: 10, count: 3 },
        { name: '练激光', type: 'drill', size: 4, tech: 'laserBox', blanks: 10, count: 5 },
        { name: '林中小路', type: 'puzzle', size: 4, blanks: 8, techs: LASER, need: { laserBox: 1 } },
        { name: '大树底下', type: 'puzzle', size: 4, blanks: 9, techs: LASER, need: { laserBox: 2 } },
        { name: '森林之心', type: 'puzzle', size: 4, blanks: 10, techs: LASER, need: { laserBox: 3 }, boss: true },
      ],
    },
    {
      id: 'w3', name: '侦探海湾', goal: '学会「小侦探」', color: '#4A9BE0',
      levels: [
        { name: '小侦探', type: 'lesson', size: 4, tech: 'detective', blanks: 9, count: 3 },
        { name: '练眼力', type: 'drill', size: 4, tech: 'detective', blanks: 9, count: 5 },
        { name: '沙滩脚印', type: 'puzzle', size: 4, blanks: 9, techs: DETECT, need: { detective: 2 } },
        { name: '灯塔谜题', type: 'puzzle', size: 4, blanks: 10, techs: DETECT, need: { detective: 2 } },
        { name: '海湾宝箱', type: 'puzzle', size: 4, blanks: 11, techs: DETECT, need: { detective: 3 }, boss: true },
      ],
    },
    {
      id: 'w4', name: '六宫雪山', goal: '挑战六宫数独', color: '#8C7BD8',
      levels: [
        { name: '变大啦', type: 'lesson', size: 6, tech: 'last', blanks: 10, count: 3 },
        { name: '雪地起步', type: 'puzzle', size: 6, blanks: 10, techs: LAST },
        { name: '雪山激光', type: 'drill', size: 6, tech: 'laserBox', blanks: 18, count: 4 },
        { name: '冰上滑行', type: 'puzzle', size: 6, blanks: 14, techs: LASER, need: { laserBox: 2 } },
        { name: '长长激光', type: 'lesson', size: 6, tech: 'laserLine', blanks: 18, count: 3 },
        { name: '雪人迷宫', type: 'puzzle', size: 6, blanks: 17, techs: LINE, need: { laserBox: 3 } },
        { name: '雪山侦探', type: 'drill', size: 6, tech: 'detective', blanks: 18, count: 4 },
        { name: '山顶旗帜', type: 'puzzle', size: 6, blanks: 20, techs: ALL, need: { laserBox: 4 }, boss: true },
      ],
    },
    {
      id: 'w5', name: '九宫星空', goal: '挑战九宫数独', color: '#E5668A',
      levels: [
        { name: '飞向星空', type: 'lesson', size: 9, tech: 'last', blanks: 20, count: 2 },
        { name: '第一颗星', type: 'puzzle', size: 9, blanks: 20, techs: LAST },
        { name: '星空激光', type: 'drill', size: 9, tech: 'laserBox', blanks: 40, count: 4 },
        { name: '星星连线', type: 'puzzle', size: 9, blanks: 30, techs: LASER, need: { laserBox: 3 } },
        { name: '星空侦探', type: 'drill', size: 9, tech: 'detective', blanks: 36, count: 4 },
        { name: '银河漫步', type: 'puzzle', size: 9, blanks: 36, techs: ALL, need: { laserBox: 6 } },
        { name: '宇宙之王', type: 'puzzle', size: 9, blanks: 44, techs: ALL, need: { laserBox: 10 }, boss: true },
      ],
    },
  ];
  worlds.forEach(w => w.levels.forEach((l, i) => { l.id = w.id + '-' + (i + 1); l.world = w; }));

  /** 自由练习：不闯关，随便玩 */
  const BURST = [5, 8, 12]; // 连击间隔（秒）：轻松、普通、挑战。题越难想得越久，间隔也越长
  const free = {};
  [
    [4, '四宫', [[6, LAST], [8, LASER], [10, ALL]]],
    [6, '六宫', [[12, LAST], [17, LINE], [22, ALL]]],
    [9, '九宫', [[24, LASER], [36, ALL], [46, ALL]]],
  ].forEach(([size, label, list]) => list.forEach(([blanks, techs], i) => {
    const id = 'free-' + size + '-' + (i + 1);
    free[id] = { id, name: label + ['轻松', '普通', '挑战'][i], type: 'puzzle', size, blanks, techs, free: true, burst: BURST[i] };
  }));

  return { worlds, all: worlds.flatMap(w => w.levels), free, BURST };
});
