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

  // ---------- 伙伴：同一个圆滚滚的身体，换颜色和耳朵 ----------
  const PETS = [
    { name: '小芽', need: 0, body: '#8ED16F', belly: '#DDF5C8', top: '<path d="M50 24V8M50 12c-3-9-14-9-17-6 2 7 11 10 17 6zM50 10c3-8 13-8 16-5-2 7-10 9-16 5z" fill="#4E9F3D" stroke="#4E9F3D" stroke-width="3" stroke-linejoin="round"/>' },
    { name: '团团', need: 200, body: '#C98B5B', belly: '#F6DFC3', top: '<circle cx="25" cy="29" r="12" fill="#C98B5B"/><circle cx="75" cy="29" r="12" fill="#C98B5B"/><circle cx="25" cy="29" r="6" fill="#F6DFC3"/><circle cx="75" cy="29" r="6" fill="#F6DFC3"/>' },
    { name: '跳跳', need: 600, body: '#F4A7BE', belly: '#FFE9F0', top: '<ellipse cx="35" cy="20" rx="8" ry="20" fill="#F4A7BE" transform="rotate(-8 35 20)"/><ellipse cx="65" cy="20" rx="8" ry="20" fill="#F4A7BE" transform="rotate(8 65 20)"/><ellipse cx="35" cy="20" rx="3.500" ry="13" fill="#FFE9F0" transform="rotate(-8 35 20)"/><ellipse cx="65" cy="20" rx="3.500" ry="13" fill="#FFE9F0" transform="rotate(8 65 20)"/>' },
    { name: '火火', need: 1200, body: '#F58A3C', belly: '#FFF0DD', top: '<path d="M18 46L20 12l24 16zM82 46L80 12 56 28z" fill="#F58A3C" stroke="#F58A3C" stroke-width="4" stroke-linejoin="round"/><path d="M24 32l1-11 9 7zM76 32l-1-11-9 7z" fill="#5A3324"/>' },
    { name: '咕咕', need: 2000, body: '#7D8FD6', belly: '#E4E9FF', top: '<path d="M22 40L18 14l22 12zM78 40l4-26-22 12z" fill="#5F71BD" stroke="#5F71BD" stroke-width="4" stroke-linejoin="round"/>', beak: true },
    { name: '角角', need: 3000, body: '#3FB8A5', belly: '#D5F5EC', top: '<path d="M30 28L24 8l14 14zM70 28L76 8 62 22zM44 23l6-15 6 15z" fill="#FFC93C" stroke="#FFC93C" stroke-width="4" stroke-linejoin="round"/>' },
    { name: '云云', need: 4500, body: '#EAF3FB', belly: '#FFFFFF', top: '<circle cx="32" cy="27" r="13" fill="#EAF3FB"/><circle cx="50" cy="20" r="15" fill="#EAF3FB"/><circle cx="68" cy="27" r="13" fill="#EAF3FB"/>' },
    { name: '星星', need: 6500, body: '#FFCF48', belly: '#FFF3C4', top: '<path d="M50 25V13" stroke="#E0A200" stroke-width="4"/><path d="M50 1l2.800 5.800 6.200.8-4.600 4.300 1.200 6.100-5.600-3-5.600 3 1.200-6.100L41 7.600l6.200-.8z" fill="#FF6B57"/>' },
  ];
  /** mood: ok 平常 | happy 开心 | think 思考 */
  function pet(i, mood = 'ok') {
    const p = PETS[i] || PETS[0], ink = '#22315B';
    const eye = x => mood === 'happy'
      ? `<path d="M${x - 5} 55q5-7 10 0" fill="none" stroke="${ink}" stroke-width="3.500" stroke-linecap="round"/>`
      : `<circle cx="${x}" cy="${mood === 'think' ? 51 : 53}" r="4.500" fill="${ink}"/><circle cx="${x + 1.500}" cy="${mood === 'think' ? 49 : 51}" r="1.500" fill="#fff"/>`;
    const mouth = p.beak ? '<path d="M45 59h10l-5 7z" fill="#FFC93C" stroke="#FFC93C" stroke-width="2" stroke-linejoin="round"/>'
      : mood === 'happy' ? `<path d="M43 61q7 10 14 0z" fill="#C8432F" stroke="${ink}" stroke-width="2.500" stroke-linejoin="round"/>`
      : mood === 'think' ? `<path d="M46 64h8" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`
      : `<path d="M44 62q6 5 12 0" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;
    return h('span.pet.' + mood, { role: 'img', 'aria-label': p.name, html: `<svg viewBox="0 0 100 104">
      ${p.top}<ellipse cx="36" cy="97" rx="10" ry="6" fill="${p.body}"/><ellipse cx="64" cy="97" rx="10" ry="6" fill="${p.body}"/>
      <path d="M50 22c24 0 35 17 35 40S70 97 50 97 15 85 15 62s11-40 35-40z" fill="${p.body}"/>
      <ellipse cx="50" cy="79" rx="19" ry="15" fill="${p.belly}"/>
      <circle cx="28" cy="62" r="5" fill="#FF6B57" opacity=".35"/><circle cx="72" cy="62" r="5" fill="#FF6B57" opacity=".35"/>
      ${eye(37)}${eye(63)}${mouth}</svg>` });
  }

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
