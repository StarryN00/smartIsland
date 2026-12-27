/*
 * 伙伴：数据、画法、解锁规则。数独和各应用共用，所以是普通脚本，不用模块。
 * 每个伙伴都是单独画的，外形各不相同；档位越高，会动的部件越多。加伙伴就在 BUDDIES 里加一项。
 */
(function (root) {
  'use strict';
  var STAR = 'M0-7L1.8-1.8 7 0 1.8 1.800 0 7-1.800 1.800-7 0-1.800-1.800z';
  var tw = function (x, y, k, s) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')"><path class="tw ' + k + '" d="' + STAR + '" fill="#FFC83D"/></g>'; };
  var INK = '#2D2A3E';
  // need：解锁需要的积分；tier：1 普通 2 活泼 3 闪亮 4 传说
  var BUDDIES = [
    // 豆豆：蛋形小机器人
    { id: 'dou', name: '豆豆', need: 0, tier: 1, fx: '',
      art: '<path class="nf" d="M75 30V14"/><circle cx="75" cy="11" r="6" fill="#F2604A"/>' +
        '<path class="nf" d="M30 92c-10 2-14 10-12 18"/><path class="nf arm-r" d="M120 92c10-4 16-12 14-22"/>' +
        '<path d="M30 88c0-34 20-58 45-58s45 24 45 58c0 30-20 44-45 44S30 118 30 88z" fill="#FFC83D"/>' +
        '<ellipse cx="75" cy="104" rx="26" ry="20" fill="#FFFDF6"/>' +
        '<circle cx="58" cy="70" r="13" fill="#fff"/><circle cx="92" cy="70" r="13" fill="#fff"/>' +
        '<g class="pup"><circle class="ns" cx="60" cy="72" r="5" fill="' + INK + '"/><circle class="ns" cx="90" cy="72" r="5" fill="' + INK + '"/></g>' +
        '<path class="nf" d="M71 70h8"/><path class="nf" d="M66 97c5 6 13 6 18 0"/>' },
    // 咕咕：猫头鹰，圆胖身子、大眼睛，会扑翅膀
    { id: 'owl', name: '咕咕', need: 200, tier: 1, fx: '',
      art: '<path class="wing l" d="M38 70c-18 8-22 32-12 48 9-7 15-17 17-30z" fill="#6F7FD0"/><path class="wing r" d="M112 70c18 8 22 32 12 48-9-7-15-17-17-30z" fill="#6F7FD0"/>' +
        '<path class="nf" d="M60 132v9M53 141h14M90 132v9M83 141h14" style="stroke:#E59A1C;stroke-width:3.5"/>' +
        '<path d="M42 48L30 16l28 14z" fill="#6F7FD0"/><path d="M108 48l12-32-28 14z" fill="#6F7FD0"/>' +
        '<path d="M75 26c-30 0-45 26-45 57 0 30 18 51 45 51s45-21 45-51c0-31-15-57-45-57z" fill="#8C9BE8"/>' +
        '<ellipse cx="75" cy="108" rx="27" ry="23" fill="#F3EEFF"/>' +
        '<path class="nf" d="M63 100l4 4 4-4M79 100l4 4 4-4M71 112l4 4 4-4"/>' +
        '<circle cx="56" cy="66" r="18" fill="#fff"/><circle cx="94" cy="66" r="18" fill="#fff"/>' +
        '<g class="pup"><circle class="ns" cx="59" cy="68" r="8" fill="' + INK + '"/><circle class="ns" cx="91" cy="68" r="8" fill="' + INK + '"/></g>' +
        '<circle class="ns" cx="62" cy="65" r="2.500" fill="#fff"/><circle class="ns" cx="94" cy="65" r="2.500" fill="#fff"/>' +
        '<path d="M68 78l7 11 7-11z" fill="#FFC83D"/>' },
    // 喵喵：小猫，大脑袋小身子，尾巴会摇
    { id: 'cat', name: '喵喵', need: 600, tier: 2, fx: 'hop',
      art: '<g class="sway"><path class="nf" d="M100 126c24 2 32-16 26-34" style="stroke-width:14"/><path class="nf" d="M100 126c24 2 32-16 26-34" style="stroke:#F7A54A;stroke-width:9"/></g>' +
        '<path d="M50 134c-5-24 5-44 25-44s30 20 25 44z" fill="#F7A54A"/>' +
        '<ellipse class="ns" cx="75" cy="118" rx="11" ry="15" fill="#FFF0DD"/><path class="nf" d="M65 134v-9M85 134v-9"/>' +
        '<path class="ear" d="M40 50L33 12l30 18z" fill="#F7A54A"/><path class="ear r" d="M110 50l7-38-30 18z" fill="#F7A54A"/>' +
        '<ellipse cx="75" cy="60" rx="42" ry="35" fill="#F7A54A"/>' +
        '<path class="nf" d="M67 27v9M75 26v11M83 27v9"/>' +
        '<g class="pup"><ellipse class="ns" cx="59" cy="58" rx="5" ry="7" fill="' + INK + '"/><ellipse class="ns" cx="91" cy="58" rx="5" ry="7" fill="' + INK + '"/></g>' +
        '<circle class="ns" cx="47" cy="70" r="6" fill="#F2604A" opacity=".35"/><circle class="ns" cx="103" cy="70" r="6" fill="#F2604A" opacity=".35"/>' +
        '<path d="M71 68h8l-4 5z" fill="#F7B5C8"/><path class="nf" d="M75 73c-2 6-9 6-11 2M75 73c2 6 9 6 11 2"/>' +
        '<path class="nf" d="M36 62l-15-4M36 69l-15 3M114 62l15-4M114 69l15 3"/>' },
    // 角角：小恐龙，侧面站着，背上有刺
    { id: 'dino', name: '角角', need: 1200, tier: 2, fx: 'hop',
      art: '<path class="tail-l" d="M52 116c-20 4-36-4-44-22 13 6 26 4 38-8z" fill="#6CBF5A"/>' +
        '<path d="M49 84l-13-7 14-5zM57 72l-10-11 15 1zM69 64l-5-13 13 6zM99 29l3-12 8 10z" fill="#FFC83D"/>' +
        '<path class="nf" d="M62 130v12h11M86 130v12h11"/>' +
        '<path d="M40 102c0-20 14-36 34-37 4 0 7 0 10 1V50c0-13 10-23 23-23s22 9 22 21-9 21-22 21h-3c2 8 3 18 3 30 0 20-14 34-33 34s-34-12-34-31z" fill="#6CBF5A"/>' +
        '<ellipse class="ns" cx="78" cy="106" rx="17" ry="21" fill="#DDF5C8"/>' +
        '<path class="nf arm-r" d="M100 86c9-1 14 3 15 9"/>' +
        '<circle cx="110" cy="44" r="9" fill="#fff"/><g class="pup"><circle class="ns" cx="112" cy="45" r="4" fill="' + INK + '"/></g>' +
        '<circle class="ns" cx="124" cy="40" r="1.500" fill="' + INK + '"/><circle class="ns" cx="99" cy="57" r="5" fill="#F2604A" opacity=".4"/>' +
        '<path class="nf" d="M107 59c6 3 13 2 18-3"/>' },
    // 飞飞：小火箭，尾焰会跳，身边有星光
    { id: 'rocket', name: '飞飞', need: 2000, tier: 3, fx: 'fly',
      art: '<g class="flame"><path d="M61 116c0 15 6 26 14 32 8-6 14-17 14-32z" fill="#FFC83D"/><path class="ns" d="M68 116c0 9 3 16 7 20 4-4 7-11 7-20z" fill="#F2604A"/></g>' +
        '<path d="M50 90c-13 6-19 19-17 34l19-10z" fill="#F2604A"/><path d="M100 90c13 6 19 19 17 34l-19-10z" fill="#F2604A"/>' +
        '<path d="M75 8c-18 14-27 39-27 64 0 16 3 31 8 46h38c5-15 8-30 8-46 0-25-9-50-27-64z" fill="#FFFDF6"/>' +
        '<path d="M75 8c-9 7-16 17-21 29h42c-5-12-12-22-21-29z" fill="#F2604A"/>' +
        '<circle cx="75" cy="68" r="18" fill="#BFE2F7"/>' +
        '<g class="pup"><circle class="ns" cx="68" cy="65" r="3.500" fill="' + INK + '"/><circle class="ns" cx="82" cy="65" r="3.500" fill="' + INK + '"/></g>' +
        '<path class="nf" d="M68 74c3 4 11 4 14 0"/><path class="nf" d="M50 100h50"/>',
      front: tw(22, 40, 'a', 1.2) + tw(132, 30, 'b', 1) + tw(136, 104, 'c', 1.3) },
    // 星星：飞碟里的小外星人，灯会闪，有光束和环绕的星星
    { id: 'ufo', name: '星星', need: 6500, tier: 4, fx: 'fly',
      back: '<circle class="halo ns" cx="75" cy="88" r="66" fill="#FFC83D"/>',
      art: '<path class="beam ns" d="M58 94L38 148h74L92 94z" fill="#FFC83D"/>' +
        '<ellipse cx="75" cy="92" rx="30" ry="9" fill="#5B43B8"/>' +
        '<path class="nf" d="M75 44v-8"/><circle cx="75" cy="34" r="3" fill="#F2604A"/>' +
        '<ellipse cx="75" cy="58" rx="15" ry="14" fill="#6CBF5A"/>' +
        '<g class="pup"><ellipse class="ns" cx="69" cy="57" rx="3.500" ry="5" fill="' + INK + '"/><ellipse class="ns" cx="81" cy="57" rx="3.500" ry="5" fill="' + INK + '"/></g>' +
        '<path class="nf" d="M71 65c2 2 6 2 8 0"/>' +
        '<path d="M45 76c0-26 13-44 30-44s30 18 30 44z" fill="#BFE2F7" fill-opacity=".45"/>' +
        '<ellipse cx="75" cy="80" rx="60" ry="17" fill="#7A5CE0"/>' +
        '<circle class="lt a" cx="30" cy="80" r="4.500" fill="#FFC83D"/><circle class="lt b" cx="52" cy="87" r="4.500" fill="#FFC83D"/><circle class="lt c" cx="75" cy="89" r="4.500" fill="#FFC83D"/><circle class="lt d" cx="98" cy="87" r="4.500" fill="#FFC83D"/><circle class="lt e" cx="120" cy="80" r="4.500" fill="#FFC83D"/>',
      front: '<g class="orbit">' + tw(75, 14, 'a', 1.2) + tw(142, 112, 'b', 1) + tw(10, 114, 'c', 1.1) + '</g>' }
  ];
  var TIERS = ['', '普通', '活泼', '闪亮', '传说'];
  // 旧版数独里 8 个伙伴的分数线，存档里只记了序号
  var LEGACY_NEED = [0, 200, 600, 1200, 2000, 3000, 4500, 6500];

  function get(id) {
    return BUDDIES.filter(function (b) { return b.id === id; })[0] || BUDDIES[0];
  }
  /** 返回一个伙伴的 SVG 字符串；id 不认识时画第一个 */
  function draw(id) {
    var b = get(id);
    return '<svg class="bd ' + b.fx + '" viewBox="0 0 150 150" role="img" aria-label="' + b.name + '">' + (b.back || '') +
      '<g class="bd-float"><g class="bd-all">' + b.art + '</g></g>' + (b.front || '') + '</svg>';
  }
  /** 这么多积分能认识哪些伙伴 */
  function unlocked(points) {
    return BUDDIES.filter(function (b) { return points >= b.need; });
  }
  /** 旧存档的序号换成新 id：按分数线对应，那一档还没有新伙伴时，用分数线更低的里面最高的 */
  function fromLegacyIndex(i) {
    var open = unlocked(LEGACY_NEED[i] || 0);
    return open[open.length - 1].id;
  }

  var api = { list: BUDDIES, tiers: TIERS, get: get, draw: draw, unlocked: unlocked, fromLegacyIndex: fromLegacyIndex };
  root.IslandBuddies = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api; // 给测试用
})(typeof window !== 'undefined' ? window : globalThis);
