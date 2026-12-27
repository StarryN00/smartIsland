/* 存档：单机版和游客只存在这台设备的浏览器里，不联网；在门户登录后存到账户里（remote.js）。 */
window.Island = window.Island || {};
(function (Island) {
  'use strict';
  const KEY = 'smart-island:v1';
  const B = window.IslandBuddies;

  const fresh = () => ({
    points: 0,          // 总积分，只增不减
    buddy: 'dou',       // 当前陪伴的伙伴，id 见 shared/buddies.js
    settings: { voice: true, sound: true, unlockAll: false },
    days: {},           // 每天的积分和时长：{ '2026-01-01': { points, seconds } }
    games: {},          // 每个游戏自己的数据，互不干扰
  });

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

  /** 把读到的内容补齐成完整存档；格式不对返回 null */
  function normalize(raw) {
    if (!isObj(raw) || !Number.isFinite(raw.points)) return null;
    const base = fresh();
    return {
      points: Math.max(0, Math.floor(raw.points)),
      // 旧存档只有序号 pet，换成新伙伴的 id
      buddy: B.list.some(b => b.id === raw.buddy) ? raw.buddy : B.fromLegacyIndex(raw.pet),
      settings: Object.assign(base.settings, isObj(raw.settings) ? raw.settings : {}),
      days: isObj(raw.days) ? raw.days : {},
      games: isObj(raw.games) ? raw.games : {},
    };
  }

  let data = fresh();
  const boot = window.__ISLAND_BOOT__;
  const remote = boot && boot.mode === 'kid' ? window.IslandRemote(boot, {
    fetch: (...a) => window.fetch(...a), storage: { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k) },
    // 不能再玩下去了：盖住页面说一句，再离开
    leave(message, how) {
      const box = document.createElement('div'), p = document.createElement('p');
      box.className = 'modal'; p.className = 'modal-card'; p.setAttribute('role', 'alert'); p.textContent = message;
      box.append(p); document.body.append(box);
      setTimeout(() => how === 'reload' ? location.reload() : location.replace(boot.home), 1500);
    },
  }) : null;
  if (remote) data = normalize(remote.initial) || data;
  else try { data = normalize(JSON.parse(localStorage.getItem(KEY))) || data; } catch (e) { /* 存档坏了就重新开始 */ }

  const store = {
    get data() { return data; },
    /** 登录后才有，见 remote.js */
    remote,
    save() {
      if (remote) { remote.save(data); return; }
      try { localStorage.setItem(KEY, JSON.stringify(data)); }
      catch (e) { console.warn('存档失败', e); }
    },
    setBuddy(id) { data.buddy = id; if (remote) remote.buddy(id); else store.save(); },
    game(id) { return data.games[id] || (data.games[id] = {}); },
    dayKey(date = new Date()) {
      const p = n => String(n).padStart(2, '0');
      return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
    },
    today() {
      const k = store.dayKey();
      return data.days[k] || (data.days[k] = { points: 0, seconds: 0 });
    },
    reset() { data = fresh(); store.save(); },
    exportText: () => JSON.stringify(data),
    importText(text) {
      let next = null;
      try { next = normalize(JSON.parse(text)); } catch (e) { /* 下面统一处理 */ }
      if (!next) return false;
      data = next; store.save();
      return true;
    },
  };
  Island.store = store;
})(window.Island);
