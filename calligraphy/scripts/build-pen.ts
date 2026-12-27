// 生成 data/pen.json：拼音字母和数字的字形轮廓（霞鹜文楷 GB，SIL OFL 1.1），印字帖上的拼音和日期用。
// 平时不用运行。要重新生成时，在临时目录装好 fontkit 和 lxgw-wenkai-gb-web，再运行：
//   node scripts/build-pen.ts <临时目录> <临时目录>/node_modules/lxgw-wenkai-gb-web/lxgwwenkaigb-regular
import { readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const [kit, fonts] = process.argv.slice(2)
const fontkit = createRequire(join(kit, 'package.json'))('fontkit')
const root = join(import.meta.dirname, '..')
const latin = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/āáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ'
const need = new Set(latin)
const out: Record<string, { w: number; d: string }> = {}

for (const f of readdirSync(fonts).filter(f => f.endsWith('.woff2'))) {
  const font = fontkit.openSync(join(fonts, f))
  for (const cp of font.characterSet as number[]) {
    const ch = String.fromCodePoint(cp)
    if (!need.has(ch) || out[ch]) continue
    const g = font.glyphForCodePoint(cp), k = 1024 / font.unitsPerEm
    // 统一到 1024 见方、y 轴向下，和笔顺数据的坐标一致
    const d = (g.path.commands as { command: string; args: number[] }[]).map(({ command, args }) =>
      ({ moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' } as Record<string, string>)[command]
      + args.map((v, i) => Math.round(i % 2 ? 901 - v * k : v * k)).join(' ')).join('')
    out[ch] = { w: Math.round(g.advanceWidth * k), d }
  }
}
const missing = [...need].filter(c => !out[c])
if (missing.length) console.log('字体里没有：', missing.join(''))
writeFileSync(join(root, 'data/pen.json'), JSON.stringify(Object.fromEntries([...need].filter(c => out[c]).map(c => [c, out[c]]))))
console.log(`已写入 ${Object.keys(out).length} 个字形`)
