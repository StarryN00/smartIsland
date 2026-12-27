const test = require('node:test');
const assert = require('node:assert');
const B = require('../shared/buddies.js');

test('伙伴按分数线排好，id 不重复，都能画出来', () => {
  assert.strictEqual(new Set(B.list.map(b => b.id)).size, B.list.length);
  assert.deepStrictEqual(B.list.map(b => b.need), B.list.map(b => b.need).sort((a, b) => a - b));
  for (const b of B.list) assert.match(B.draw(b.id), /^<svg[^]*<\/svg>$/);
  assert.strictEqual(B.draw('不存在'), B.draw('dou'));
});

test('积分到了才解锁', () => {
  assert.deepStrictEqual(B.unlocked(0).map(b => b.id), ['dou']);
  assert.deepStrictEqual(B.unlocked(1200).map(b => b.id), ['dou', 'owl', 'cat', 'dino']);
});

test('旧存档的序号能换成新伙伴，没有对应的退回低一档', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6, 7].map(B.fromLegacyIndex), ['dou', 'owl', 'cat', 'dino', 'rocket', 'rocket', 'rocket', 'ufo']);
  assert.strictEqual(B.fromLegacyIndex(99), 'dou');
});
