// 把根目录的数独复制到 public/play/sudoku/，并生成门户版 index.html。dev 和 build 之前自动运行
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '../..'), out = join(import.meta.dirname, '../public/play/sudoku')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const d of ['core', 'games', 'audio', 'css', 'shared']) cpSync(join(root, d), join(out, d), { recursive: true })

const swap = (html, from, to) => {
  if (!html.includes(from)) throw new Error(`index.html 里找不到：${from}`)
  return html.replace(from, () => to)
}
const version = f => createHash('sha1').update(readFileSync(join(root, f))).digest('hex').slice(0, 10)
let html = readFileSync(join(root, 'index.html'), 'utf8')
// 按文件内容加版本号，改过的文件才会重新下载
html = html.replace(/(src|href)="([^"]+\.(?:js|css))"/g, (_, k, f) =>
  `${k}="${f}?v=${version(f)}"`)
// 地址是 /play/sudoku（没有结尾的斜杠），用 base 让相对路径仍然对得上
html = swap(html, '<head>', '<head>\n<base href="/play/sudoku/">')
// 启动信息和登录后的存档只有门户版需要。remote.js 不在 index.html 里，版本号在这里加
html = swap(html, '<script src="core/store.js', `<script src="/api/play/boot.js?project=sudoku"></script>\n<script src="core/remote.js?v=${version('core/remote.js')}"></script>\n<script src="core/store.js`)
writeFileSync(join(out, 'index.html'), html)
