/*
 * 门户里登录后用的存档：初始数据来自启动信息，改动发回服务器。
 * 只有门户版会引入这个文件（见 portal/scripts/sync-sudoku.mjs），单机版和游客不用。
 * 没发出去的分数和存档先留在浏览器里，断网、关页面都不会丢，下次打开接着发。
 */
(function (root) {
  'use strict';
  /** env 用来在测试里替换浏览器的东西 */
  root.IslandRemote = function (boot, env) {
    const { fetch, storage, leave, wait = 2000, retry = 10000 } = env;
    const kid = boot.kid.id, project = boot.project;
    const QUEUE = 'smart-island:queue:' + kid, DRAFT = 'smart-island:draft:' + kid;
    const memory = {}; // 浏览器不让存东西时的后备
    const read = k => { try { return JSON.parse(storage.getItem(k)); } catch (e) { return memory[k] || null; } };
    const write = (k, v) => { try { v ? storage.setItem(k, JSON.stringify(v)) : storage.removeItem(k); } catch (e) { memory[k] = v; } };
    const queue = () => read(QUEUE) || [];
    const p2 = n => String(n).padStart(2, '0');
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
    // 家里用 http 打开时没有 crypto.randomUUID
    const newKey = () => today() + '-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

    let rev = boot.rev || 0, sent = JSON.stringify(boot.progress || null), text = sent;
    let unsure = null; // 发出去了但没收到回复的内容：服务器可能已经存了
    let timer, putting = null, draining = null, seconds = 0, dead = false;

    async function call(method, path, body, dying) {
      const s = JSON.stringify({ kid, project, ...body });
      // keepalive：关掉页面也会发完，但浏览器限制 64KB；超过的靠草稿，下次再发
      const r = await fetch('/api/play/' + path, { method, body: s, headers: { 'content-type': 'application/json' }, keepalive: !!dying && new TextEncoder().encode(s).length < 60000 });
      if (r.status === 401) stop('需要重新登录，正在回首页', 'home');
      if (r.status === 409) {
        const j = await r.json();
        if (j.reason === 'kid') stop('已经换了小朋友，正在回首页', 'home');
        // 服务器上的就是刚才没收到回复的那一份，不是别的设备改的，接着存就行
        else if (path === 'progress' && mine(j.rev, j.data, rev, unsure)) { rev = j.rev; sent = unsure; unsure = null; }
        else { write(DRAFT, null); stop('在别的设备上玩过了，正在更新', 'reload'); }
      }
      return r;
    }
    function stop(message, how) { if (!dead) { dead = true; clearTimeout(timer); leave(message, how); } }

    // ---------- 存档 ----------
    const mine = (nowRev, nowData, was, body) => !!body && nowRev === was + 1 && JSON.stringify(nowData) === body;
    const draft = () => write(DRAFT, { rev, unsure, data: JSON.parse(text) });
    const later = ms => { clearTimeout(timer); timer = setTimeout(() => push(), ms); };
    function push(dying) {
      clearTimeout(timer);
      if (putting) return putting.then(() => push(dying));
      if (dead || text === sent) return Promise.resolve();
      const body = unsure || text; // 上次没收到回复的，先原样重发一次，弄清服务器存了没有
      let ok = false;
      unsure = body; draft();
      putting = call('PUT', 'progress', { rev, data: JSON.parse(body) }, dying).then(async r => {
        if (r.ok) { rev = (await r.json()).rev; sent = body; unsure = null; ok = true; }
        else if (r.status === 400 || r.status === 413) { console.warn('存档没有被接受', r.status); sent = body; unsure = null; } // 重发也没用
        else if (r.status === 409) ok = true; // call() 里已经对上版本，接着发新的
      }).catch(() => {}).then(() => {
        putting = null;
        if (dead) return;
        if (text === sent) write(DRAFT, null); else { draft(); later(ok ? wait : retry); }
      });
      return putting;
    }
    function save(data) {
      if (dead) return;
      const next = JSON.stringify({ game: data.games[project] || {}, settings: data.settings });
      if (next === text) return;
      text = next; draft();
      if (!putting) later(wait);
    }

    // ---------- 积分 ----------
    let drainTimer;
    function drain() {
      clearTimeout(drainTimer);
      return draining || (draining = (async () => {
        for (let q; !dead && (q = queue()).length;) {
          const e = q[0], r = await call('POST', 'points', e);
          if (dead) return;
          // 400 和 422 是服务器不认这笔，重发也没用；其他错误过一会儿再试
          if (!r.ok && r.status !== 400 && r.status !== 422) throw new Error('稍后再发');
          const rest = queue().filter(x => x.key !== e.key);
          write(QUEUE, rest.length ? rest : null);
        }
      })().catch(() => { drainTimer = setTimeout(drain, retry); }).then(() => { draining = null; }));
    }
    function points(amount, reason) {
      if (dead) return;
      write(QUEUE, [...queue(), { amount, reason, key: newKey(), day: today() }]);
      drain();
    }

    // ---------- 时长 ----------
    function sendTime(dying) {
      const s = Math.min(300, seconds);
      if (dead || s < 1) return Promise.resolve();
      seconds -= s;
      return call('POST', 'time', { day: today(), seconds: s }, dying).then(r => { if (r.status >= 500) seconds += s; }, () => { seconds += s; });
    }
    function time(s) { seconds += s; if (seconds >= 60) sendTime(); }

    // 上次没发完的存档：只有服务器还停在那个版本，或者停在自己发的那一份时，才接着用
    const left = read(DRAFT);
    if (left && left.data && (left.rev === rev || mine(rev, boot.progress, left.rev, left.unsure))) { text = JSON.stringify(left.data); if (text !== sent) later(0); }
    else if (left) write(DRAFT, null);
    if (queue().length) setTimeout(drain, 0);

    const progress = JSON.parse(text) || {};
    return {
      /** 拼成 store.js 认识的完整存档 */
      initial: { points: boot.kid.points + queue().reduce((n, e) => n + e.amount, 0), buddy: boot.kid.buddy, settings: progress.settings || {}, days: {}, games: { [project]: progress.game || {} } },
      save, points, time,
      /** 要等积分先到，不然服务器会认为还没解锁 */
      buddy: id => drain().then(() => call('POST', 'buddy', { buddy: id })).catch(() => {}),
      /** 离开前把没发的都发掉，最多等 1.5 秒 */
      flush: dying => Promise.race([Promise.all([push(dying), drain(), sendTime(dying)]), new Promise(r => setTimeout(r, 1500))]),
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
