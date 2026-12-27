/* 界面小工具：建元素、图标、伙伴形象、撒花。 */
(function (Island) {
  'use strict';

  /** h('button.big', { onclick }, '文字', 子元素...) */
  function h(tag, props, ...kids) {
    const [name, ...cls] = tag.split('.');
    const el = document.createElement(name);
    if (cls.length) el.className = cls.join(' ');
    if (name === 'button') el.type = 'button';
    for (const k in props || {}) {
      const v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v; // 只用于本文件里写死的 SVG
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'class') el.className += ' ' + v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
    return el;
  }

  const ICONS = {
    star: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    back: '<path d="M14.5 5L7.5 12l7 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="3" fill="currentColor"/><path d="M8 11V8a4 4 0 018 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/>',
    voice: '<path d="M4 9.5v5h3.5L13 19V5L7.500 9.500z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M16.500 9a4.500 4.500 0 010 6M19 6.500a8 8 0 010 11" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
    mute: '<path d="M4 9.5v5h3.5L13 19V5L7.500 9.500z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M16.500 9.500l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>',
    bulb: '<path d="M12 2.500a6.500 6.500 0 00-3.600 11.900c.7.500 1.100 1.200 1.100 2V17h5v-.6c0-.8.400-1.500 1.100-2A6.500 6.500 0 0012 2.500z" fill="currentColor"/><path d="M9.800 20h4.400" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>',
    flag: '<path d="M6 21V4" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/><path d="M7 4h11l-3 4 3 4H7z" fill="currentColor" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/>',
  };
  const icon = name => h('span.icon', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>` });

  // ---------- 伙伴：形象和动画在 shared/buddies.js、buddies.css ----------
  const PETS = window.IslandBuddies.list;
  /** mood: ok 平常 | happy 开心 | think 思考。只有开心时才动，做题时不分散注意力 */
  const pet = (id, mood = 'ok') => h('span.pet.' + mood, { class: mood === 'happy' ? 'is-active' : 'is-quiet', html: window.IslandBuddies.draw(id) });

  const stars = (n, max = 3) => h('span.stars', { role: 'img', 'aria-label': n + '颗星' },
    Array.from({ length: max }, (_, i) => h('span', { class: i < n ? 'on' : 'off' }, icon('star'))));

  /** 撒花 */
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = h('div.confetti', { 'aria-hidden': 'true' });
    const colors = ['#FFC93C', '#FF6B57', '#4A9BE0', '#7CC66B', '#8C7BD8'];
    for (let i = 0; i < 60; i++) box.append(h('i', { style:
      `left:${Math.random() * 100}%;background:${colors[i % 5]};animation-delay:${Math.random() * 0.6}s;animation-duration:${1.8 + Math.random() * 1.4}s;--drift:${Math.random() * 160 - 80}px` }));
    document.body.append(box);
    setTimeout(() => box.remove(), 4200);
  }

  Island.ui = { h, icon, pet, stars, confetti, PETS };
})(window.Island);
