// 登录后的存档：断网、关页面、两台设备同时玩，分数和进度都不能丢或重复
const test = require('node:test');
const assert = require('node:assert');
require('../core/remote.js');

const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
/** 一个假服务器和假浏览器存储，可以断网 */
function world() {
  const w = { rev: 0, data: null, points: 0, keys: new Set(), seconds: 0, buddy: 'dou', online: true, kid: 7, calls: [], disk: {}, left: [] };
  w.storage = { getItem: k => w.disk[k] ?? null, setItem: (k, v) => { w.disk[k] = v; }, removeItem: k => { delete w.disk[k]; } };
  w.fetch = async (path, o) => {
    const b = JSON.parse(o.body), name = path.split('/').pop();
    w.calls.push(name);
    if (w.hold) await w.hold;
    if (!w.online) throw new TypeError('断网');
    const reply = (status, j = {}) => ({ ok: status < 300, status, json: async () => j });
    if (w.expired) return reply(401);
    if (b.kid !== w.kid) return reply(409, { reason: 'kid' });
    if (name === 'progress') { if (b.rev !== w.rev) return reply(409, { reason: 'rev', rev: w.rev, data: w.data }); w.data = b.data; return w.lost ? (w.rev++, Promise.reject(new TypeError('回复丢了'))) : reply(200, { rev: ++w.rev }); }
    if (name === 'points') { if (b.amount > 200) return reply(422); if (!w.keys.has(b.key)) { w.keys.add(b.key); w.points += b.amount; } return w.lost ? Promise.reject(new TypeError('回复丢了')) : reply(200, { points: w.points }); }
    if (name === 'time') { w.seconds += b.seconds; return reply(200); }
    if (name === 'buddy') { if (w.points < 200) return reply(422); w.buddy = b.buddy; return reply(200); }
  };
  w.open = () => IslandRemote({ project: 'sudoku', rev: w.rev, progress: w.data, kid: { id: 7, points: w.points, buddy: w.buddy } },
    { fetch: w.fetch, storage: w.storage, leave: (m, how) => w.left.push(how), wait: 5, retry: 15 });
  return w;
}
const save = n => ({ settings: { voice: true }, games: { sudoku: { n } } });

test('改动合并后发出，内容没变不重复发', async () => {
  const w = world(), r = w.open();
  r.save(save(1)); r.save(save(2)); r.save(save(2));
  await tick(20);
  r.save(save(2)); await tick(20);
  assert.deepStrictEqual([w.calls, w.data.game, w.rev, w.disk], [['progress'], { n: 2 }, 1, {}]);
  r.save(save(3)); await r.flush();
  assert.deepStrictEqual([w.data.game, w.rev], [{ n: 3 }, 2]);
});

test('断网时玩的，关掉页面再打开还在，联网后补上', async () => {
  const w = world(), r = w.open();
  w.online = false;
  r.points(10, '答对'); r.points(15, '答对'); r.save(save(5));
  await tick(8);
  const again = w.open(); // 还没联网就重新打开
  assert.deepStrictEqual([again.initial.points, again.initial.games.sudoku], [25, { n: 5 }]);
  w.online = true;
  await tick(60);
  assert.deepStrictEqual([w.points, w.data.game, w.keys.size], [25, { n: 5 }, 2]);
  assert.deepStrictEqual(w.disk, {});
});

test('服务器记上了但回复丢了：分数不会加两次，存档不会当成冲突丢掉', async () => {
  const w = world(), r = w.open();
  w.lost = true;
  r.points(10, '答对'); r.save(save(1)); await tick(8);
  r.save(save(2));
  w.lost = false; await tick(40); // 同一个页面里重试
  assert.deepStrictEqual([w.data.game, w.left], [{ n: 2 }, []]);
  w.lost = true; r.save(save(3)); await tick(8); r.save(save(4));
  const again = w.open(); w.lost = false; // 没等到重试就重新打开
  await tick(60);
  assert.deepStrictEqual([w.points, w.data.game], [10, { n: 4 }]);
  assert.strictEqual(again.initial.games.sudoku.n, 4);
});

test('发送途中又有新改动：旧的发完接着发新的', async () => {
  const w = world(), r = w.open();
  let go; w.hold = new Promise(ok => { go = ok; });
  r.save(save(1)); await tick(8); r.save(save(2));
  w.hold = null; go(); await tick(30);
  assert.deepStrictEqual([w.data.game, w.rev, w.left], [{ n: 2 }, 2, []]);
});

test('别的设备先存过：不覆盖，提示后刷新，用服务器上的', async () => {
  const w = world(), a = w.open(), b = w.open();
  a.save(save(1)); await a.flush();
  b.save(save(99)); await b.flush();
  assert.deepStrictEqual([w.data.game, w.left], [{ n: 1 }, ['reload']]);
  assert.strictEqual(w.open().initial.games.sudoku.n, 1);
});

test('别的标签页换了孩子，或登录失效：分数留着，不会记到别人头上', async () => {
  const w = world(), r = w.open();
  w.kid = 8;
  r.points(10, '答对'); await tick(20);
  assert.deepStrictEqual([w.points, w.left], [0, ['home']]);
  w.kid = 7; w.expired = true;
  w.open(); await tick(20);
  w.expired = false;
  w.open(); await tick(20);
  assert.strictEqual(w.points, 10);
});

test('服务器不认的分数丢掉，不会卡住后面的；选伙伴等积分先到；时长攒够一分钟再发', async () => {
  const w = world(), r = w.open();
  r.points(999, '乱来'); r.points(200, '过关');
  await r.buddy('owl');
  assert.deepStrictEqual([w.points, w.buddy], [200, 'owl']);
  r.time(30); assert.ok(!w.calls.includes('time'));
  r.time(40); await tick(5); assert.strictEqual(w.seconds, 70);
  r.time(12); await r.flush(true); assert.strictEqual(w.seconds, 82);
});
