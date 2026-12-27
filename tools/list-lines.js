// 按 index.html 的顺序加载全部脚本，列出游戏里会说的所有话和连击播报（JSON）
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
module.exports = function () {
  const win = { console }; win.window = win.self = win;
  vm.createContext(win);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const [, src] of html.matchAll(/<script src="([^"]+)"/g)) {
    const f = path.join(root, src);
    if (fs.existsSync(f)) vm.runInContext(fs.readFileSync(f, 'utf8'), win, { filename: src });
  }
  return { lines: [...win.Island.allLines()], shouts: [...win.Island.allShouts()], pack: win.Island.voicePack || {} };
};
if (require.main === module) {
  const { lines, shouts } = module.exports();
  console.log(JSON.stringify({ lines, shouts }));
}
