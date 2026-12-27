/* 声音：音效用 WebAudio 现场合成，朗读用系统自带语音，都不需要素材文件。 */
(function (Island) {
  'use strict';
  let ctx = null;
  const on = k => Island.store.data.settings[k];

  function tone(freq, at, len, type = 'triangle', vol = 0.16) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + len + 0.02);
  }
  const SOUNDS = {
    tap: () => tone(520, 0, 0.08, 'sine', 0.08),
    // 连对越多，音调越高
    right: (combo = 0) => { const k = Math.pow(2, Math.min(combo, 12) / 12); tone(523 * k, 0, 0.16); tone(784 * k, 0.08, 0.24); },
    // 填错的声音要轻，不吓人
    wrong: () => { tone(260, 0, 0.14, 'sine', 0.1); tone(220, 0.1, 0.18, 'sine', 0.1); },
    laser: () => { tone(880, 0, 0.12, 'sine', 0.06); tone(1175, 0.07, 0.2, 'sine', 0.06); },
    // 连击：一串越来越高、越来越长的号角
    burst: (k = 2) => {
      const notes = [392, 523, 659, 784, 1047].slice(0, k);
      notes.forEach((f, i) => { tone(f, i * 0.06, 0.2, 'square', 0.05); tone(f * 1.5, i * 0.06, 0.25, 'triangle', 0.1); });
      tone(98, 0, 0.35, 'sine', 0.25);
    },
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3)),
  };

  Island.sfx = function (name, arg) {
    if (!on('sound')) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      SOUNDS[name](arg);
    } catch (e) { /* 没有声音也能玩 */ }
  };

  // ---------- 说话：优先播放录好的真人感语音，没录过的才用系统语音 ----------
  const synth = window.speechSynthesis;
  function zhVoice() {
    const list = synth.getVoices().filter(v => /^zh[-_](CN|Hans)/i.test(v.lang));
    return list.find(v => /tingting|婷婷/i.test(v.name)) || list.find(v => v.default) || list[0];
  }
  function robot(text, done) {
    if (!synth) return done();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN'; u.rate = 0.9; u.pitch = 1.1; u.onend = done;
    const v = zhVoice(); if (v) u.voice = v;
    synth.speak(u);
  }

  // 全程只用一个播放器：iPad 要求它先在手指点击时播放过一次，之后才能自动播放
  let player = null, turn = 0;
  const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
  const getPlayer = () => player || (player = new Audio());
  function unlock() {
    const p = getPlayer();
    if (p.paused) { p.src = SILENCE; p.play().catch(() => {}); }
  }
  if (window.addEventListener) window.addEventListener('click', unlock, { capture: true, once: true });

  /** 朗读一句或几句话；force 为 true 时（孩子点了小喇叭）即使关了自动朗读也读 */
  Island.say = function (text, force) {
    Island.hush();
    if (!(force || on('voice'))) return;
    const queue = [].concat(text).filter(Boolean), mine = turn, pack = Island.voicePack || {};
    (function next() {
      if (mine !== turn || !queue.length) return; // 已经在说别的了
      const line = queue.shift();
      if (!pack[line]) return robot(line, next);
      const p = getPlayer();
      p.onended = next;
      p.onerror = () => { p.onended = p.onerror = null; if (mine === turn) robot(line, next); }; // 文件丢了也能出声
      p.src = 'audio/' + pack[line];
      p.play().catch(() => {}); // 还没点过屏幕时浏览器不让出声，忽略即可
    })();
  };
  Island.hush = function () {
    turn++;
    if (synth) synth.cancel();
    // 解锁用的静音不打断，否则 iPad 可能不认这次点击
    if (player && player.onended) { player.onended = player.onerror = null; player.pause(); }
  };
})(window.Island);
