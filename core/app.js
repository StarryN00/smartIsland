/*
 * 平台外壳：首页、伙伴屋、家长页、路由、积分、过关弹窗。
 * 游戏通过 Island.registerGame() 接入，写法见 README.md。
 */
(function (Island) {
  'use strict';
  const { store, ui } = Island;
  const { h, icon, pet, PETS } = ui;
  const boot = window.__ISLAND_BOOT__; // 放在门户里运行时才有，见 tasks/architecture-portal.md 第 6 节
  const games = [];
  let cleanup = null, pointsEl = null, playing = false, streakSeconds = 0;
  let newFriends = []; // 刚解锁、还没庆祝的伙伴

  Island.registerGame = g => games.push(g);

  // ---------- 平台自己会说的话 ----------
  const SAY = { friend: '还认识了新伙伴！', rest: '玩了好久啦，看看窗外，让眼睛休息一下吧。', hello: p => `我是${p.name}，我来陪你！` };
  /** 全部台词：平台的加上各个游戏的（游戏用 lines() 提供），供录音工具使用 */
  Island.allLines = () => [...new Set([SAY.friend, SAY.rest, ...PETS.map(SAY.hello), ...games.flatMap(g => g.lines ? g.lines() : [])])];
  /** 需要用气势播报声来录的话（游戏用 shouts() 提供） */
  Island.allShouts = () => [...new Set(games.flatMap(g => g.shouts ? g.shouts() : []))];
  Island.go = path => {
    // 在门户里，首页和伙伴屋用门户的
    if (boot && (path === '' || path === 'pets')) {
      const to = path ? boot.me : boot.home;
      // 先把进度发完再走，首页看到的才是最新的
      if (store.remote) store.remote.flush().then(() => { location.href = to; }); else location.href = to;
    }
    else location.hash = '#/' + path;
  };

  // ---------- 积分 ----------
  const friendCount = pts => PETS.filter(p => pts >= p.need).length;

  /** reason 会记进账本，给家长看 */
  Island.addPoints = function (n, reason = '练习') {
    const before = friendCount(store.data.points);
    store.data.points += n;
    store.today().points += n;
    const after = friendCount(store.data.points);
    for (let i = before; i < after; i++) newFriends.push(PETS[i]);
    if (store.remote) store.remote.points(n, reason);
    store.save();
    if (pointsEl) {
      pointsEl.lastChild.textContent = store.data.points;
      pointsEl.classList.remove('bump'); void pointsEl.offsetWidth; pointsEl.classList.add('bump');
    }
  };

  // ---------- 顶栏 ----------
  function topbar(title, backTo) {
    pointsEl = h('button.points', { 'aria-label': '我的积分，去伙伴屋', onclick: () => Island.go('pets') }, icon('star'), h('b', null, store.data.points));
    const s = store.data.settings;
    const mute = h('button.round', { 'aria-label': '声音开关', 'aria-pressed': String(s.voice), onclick: () => {
      s.voice = s.sound = !s.voice; store.save();
      if (!s.voice) Island.hush();
      mute.setAttribute('aria-pressed', String(s.voice));
      mute.replaceChildren(icon(s.voice ? 'voice' : 'mute'));
    } }, icon(s.voice ? 'voice' : 'mute'));
    return h('header.topbar', null,
      backTo !== undefined && h('button.round', { 'aria-label': '返回', onclick: () => Island.go(backTo) }, icon('back')),
      h('h1', null, boot && h('small.crumb', null, boot.subject + ' › '), title), pointsEl, mute);
  }

  /** 到下一个伙伴的进度 */
  function friendProgress() {
    const pts = store.data.points, next = PETS.find(p => p.need > pts);
    if (!next) return h('p.next-friend', null, '所有伙伴都到齐啦！');
    const prev = PETS[friendCount(pts) - 1].need;
    return h('div.next-friend', null,
      h('span', null, `再得 ${next.need - pts} 分，认识新伙伴`),
      h('div.bar', null, h('i', { style: `width:${Math.max(4, (pts - prev) / (next.need - prev) * 100)}%` })));
  }

  // ---------- 首页 ----------
  function home(root) {
    const hour = new Date().getHours();
    root.className = 'at-home';
    const hello = hour < 11 ? '早上好' : hour < 18 ? '你好呀' : '晚上好';
    root.append(topbar('聪明岛'),
      h('main.home', null,
        h('section.greet', null,
          h('button.pet-btn', { 'aria-label': '去伙伴屋', onclick: () => Island.go('pets') }, pet(store.data.buddy, 'happy')),
          h('div', null, h('h2', null, `${hello}，今天去哪儿玩？`), friendProgress())),
        h('div.places', null,
          games.map(g => h('button.place', { style: `--c:${g.color}`, onclick: () => Island.go('game/' + g.id) },
            h('span.place-art', null, g.art()),
            h('span.place-text', null, h('b', null, g.name), h('span', null, g.summary(store.game(g.id)))))),
          h('div.place.empty', null, h('b', null, '新地方建设中')))),
      h('footer.foot', null, h('button.link', { onclick: () => Island.go('parent') }, '家长入口')));
  }

  // ---------- 伙伴屋 ----------
  function petsPage(root) {
    const list = h('div.pets-grid');
    const draw = () => list.replaceChildren(...PETS.map(p => {
      const open = store.data.points >= p.need;
      return h('button.pet-card', { class: open ? '' : 'locked', disabled: !open, 'aria-pressed': String(p.id === store.data.buddy), onclick: () => {
        store.setBuddy(p.id); Island.sfx('right'); Island.say(SAY.hello(p)); draw();
      } }, pet(p.id, p.id === store.data.buddy ? 'happy' : 'ok'), h('b', null, open ? p.name : '？？'),
      h('span', null, !open ? `${p.need} 分` : p.id === store.data.buddy ? '正在陪你' : '选它'));
    }));
    draw();
    root.append(topbar('伙伴屋', ''), h('main.page', null, friendProgress(), list));
  }

  // ---------- 家长页 ----------
  let parentOk = false;
  function parentPage(root) {
    const main = h('main.page.parent');
    root.append(topbar('家长页', ''), main);
    if (!parentOk) {
      const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4);
      const input = h('input', { type: 'text', inputmode: 'numeric', 'aria-label': '答案', autocomplete: 'off' });
      const msg = h('p.note', { role: 'status' });
      main.append(h('form.card.gate', { onsubmit: e => {
        e.preventDefault();
        if (Number(input.value) === a * b) { parentOk = true; route(); }
        else { msg.textContent = '答案不对，再试一次。'; input.select(); }
      } }, h('h2', null, '请家长回答'), h('label', null, `${a} × ${b} = `, input), h('button.btn', { type: 'submit' }, '进入'), msg));
      return;
    }
    const d = store.data;
    const week = Array.from({ length: 7 }, (_, i) => {
      const t = new Date(); t.setDate(t.getDate() - 6 + i);
      const v = d.days[store.dayKey(t)] || { points: 0, seconds: 0 };
      return h('tr', null, h('td', null, `${t.getMonth() + 1}月${t.getDate()}日`), h('td', null, `${Math.round(v.seconds / 60)} 分钟`), h('td', null, `${v.points} 分`));
    });
    const status = h('p.note', { role: 'status' });
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      if (!file.files[0]) return;
      if (!confirm('恢复备份会覆盖现在的进度，确定吗？')) { file.value = ''; return; }
      if (store.importText(await file.files[0].text())) route();
      else status.textContent = '这个文件不是聪明岛的备份，进度没有改动。';
    } });
    const unlock = h('input', { type: 'checkbox', onchange: () => { d.settings.unlockAll = unlock.checked; store.save(); } });
    unlock.checked = d.settings.unlockAll;
    main.append(
      ...games.filter(g => g.report).map(g => h('section.card', null, h('h2', null, g.name + '：学得怎么样'), g.report(store.game(g.id)))),
      h('section.card', null, h('h2', null, '最近七天'), h('table', null, h('thead', null, h('tr', null, h('th', null, '日期'), h('th', null, '练习时间'), h('th', null, '得分'))), h('tbody', null, week))),
      h('section.card', null, h('h2', null, '设置'),
        h('label.check', null, unlock, '打开全部关卡（孩子已经会了，想直接玩后面的）'),
        h('p', null, '进度只存在这台设备的这个浏览器里。换设备或清理浏览器之前，请先备份。'),
        h('div.row', null,
          h('button.btn.plain', { onclick: () => {
            const url = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' }));
            h('a', { href: url, download: `聪明岛备份-${store.dayKey()}.json` }).click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          } }, '备份进度'),
          h('button.btn.plain', { onclick: () => file.click() }, '恢复备份'), file,
          h('button.btn.danger', { onclick: () => { if (confirm('清空后，积分、星星和伙伴都会没有，不能找回。确定清空吗？')) { store.reset(); route(); } } }, '清空进度')),
        status));
  }

  // ---------- 过关弹窗（所有游戏共用） ----------
  /** o: { title, stars, points, lines（文字或元素）, say（接在标题后面念的话）, actions: [{ label, run, main }] } */
  Island.finish = function (o) {
    const friends = newFriends; newFriends = [];
    const rest = streakSeconds >= 20 * 60;
    if (rest) streakSeconds = 0;
    const box = h('div.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title },
      h('div.modal-card', null,
        pet(store.data.buddy, 'happy'), h('h2', null, o.title),
        o.stars !== undefined && ui.stars(o.stars),
        h('p.gain', null, `+${o.points} 分`),
        (o.lines || []).map(t => typeof t === 'string' ? h('p', null, t) : t),
        friends.map(p => h('div.new-friend', null, pet(p.id, 'happy'), h('div', null, h('b', null, `新伙伴${p.name}来啦！`),
          h('button.link', { onclick: e => { store.setBuddy(p.id); e.target.textContent = '好，它会陪着你'; } }, '让它陪我')))),
        rest && h('p.rest', null, '玩了 20 分钟啦，看看窗外，让眼睛休息一下。'),
        h('div.modal-actions', null, o.actions.map(a => h('button.btn', { class: a.main ? '' : 'plain', onclick: () => { box.remove(); a.run(); } }, a.label)))));
    document.getElementById('app').append(box);
    box.querySelector('.btn').focus({ preventScroll: true });
    Island.sfx('win'); ui.confetti();
    Island.say([o.title, friends.length && SAY.friend, ...(o.say || []), rest && SAY.rest]);
  };

  /** 门户里的游客提示：还能试玩几天 */
  const trialNote = () => h('p.trial', null, `还能试玩 ${boot.trial.daysLeft} 天，注册后进度不会丢。`, h('a', { href: boot.register }, '去注册'));

  // ---------- 路由 ----------
  function route() {
    if (boot && boot.leaving) return; // 试玩到期等情况，正在跳去别的页面
    // 门户里没有自己的首页、伙伴屋和家长页，直接进游戏
    if (boot && !location.hash.startsWith('#/game/')) {
      location.replace(location.pathname + '#/game/' + boot.project);
      return;
    }
    if (cleanup) cleanup();
    cleanup = null; playing = false;
    Island.hush();
    const root = document.getElementById('app');
    root.replaceChildren();
    root.className = '';
    window.scrollTo(0, 0);
    const [page, id, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
    const game = page === 'game' && games.find(g => g.id === id);
    if (game) {
      cleanup = game.mount(root, {
        data: store.game(id), save: store.save, topbar,
        go: sub => Island.go('game/' + id + (sub ? '/' + sub : '')),
        path: rest, base: 'game/' + id,
        setPlaying: v => { playing = v; }, // 只有真正在做题时才计时
      }) || null;
      if (boot && boot.trial && !rest.length) root.querySelector('.topbar').after(trialNote());
    } else if (page === 'pets') petsPage(root);
    else if (page === 'parent') parentPage(root);
    else home(root);
    if (page !== 'parent') parentOk = false;
  }
  Island.refresh = route;

  Island.start = function () {
    window.addEventListener('hashchange', route);
    if (store.remote) {
      const flush = () => { if (document.hidden) store.remote.flush(true); };
      document.addEventListener('visibilitychange', flush);
      window.addEventListener('pagehide', () => store.remote.flush(true));
    }
    let last = Date.now();
    setInterval(() => {
      const now = Date.now(), dt = (now - last) / 1000; last = now;
      // 页面被挂起后恢复时 dt 会很大，视为休息过了
      if (dt > 120) { streakSeconds = 0; return; }
      if (!playing || document.hidden) return;
      store.today().seconds += Math.round(dt); streakSeconds += dt;
      if (store.remote) store.remote.time(Math.round(dt));
      store.save();
    }, 5000);
    route();
  };
})(window.Island);
