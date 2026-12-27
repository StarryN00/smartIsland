// 生成 data/chars.json：3500 个课标常用字及其属性。运行：npm run build:chars
// 来源：课标字表（data/source）、笔画与结构（cnchar）、笔顺轮廓（hanzi-writer-data）、字频（Jun Da）
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const root = join(import.meta.dirname, '..')
const cnchar = require('cnchar')
cnchar.use(require('cnchar-order'), require('cnchar-radical'))

const list = (f: string) =>
  readFileSync(join(root, 'data/source', f), 'utf8').split('\n')
    .map(s => s.trim()).filter(s => s && !s.startsWith('#')).map(s => [...s][0])

const base = list('base300.txt'), one = list('l1.txt'), two = list('l2.txt')
const single = new Set(list('duti.txt'))
const freq = new Map(list('freq.txt').map((c, i) => [c, i + 1]))

// 笔画名称 → 基本笔画。复合笔画会同时算进多类，例如「横折钩」含折和钩
function strokeTypes(name: string, median: number[][]): string[] {
  let n = name.replace(/\d/g, '')
  if (n === '横撇|横钩') {
    // 数据源不区分这两种，用收笔方向判断：横撇会向左下拉得很长
    const xs = median.map(p => p[0]), ys = median.map(p => p[1])
    n = Math.max(...ys) - Math.min(...ys) > (Math.max(...xs) - Math.min(...xs)) * 0.55 ? '横撇' : '横钩'
  }
  n = n.split('|')[0]
  const simple: Record<string, string> = {
    横: 'heng', 竖: 'shu', 撇: 'pie', 捺: 'na', 点: 'dian', 提: 'ti',
    竖钩: 'gou', 弯钩: 'gou', 斜钩: 'gou', 卧钩: 'gou',
  }
  if (simple[n]) return [simple[n]]
  const t: string[] = []
  if (/[折弯]/.test(n) || /^(横撇|撇点|竖提|横钩|横斜钩)/.test(n)) t.push('zhe')
  if (n.includes('钩')) t.push('gou')
  if (n.endsWith('撇')) t.push('pie')
  if (n.endsWith('提')) t.push('ti')
  if (!t.length) throw new Error(`未归类的笔画：${name}`)
  return t
}

// cnchar 缺结构和部首的字，人工补齐
const PATCH: Record<string, [string, string]> = {
  棒: ['左右', '木'], 爆: ['左右', '火'], 币: ['上下', '巾'], 仇: ['左右', '亻'], 刺: ['左右', '刂'],
  弹: ['左右', '弓'], 毒: ['上下', '母'], 赌: ['左右', '贝'], 棍: ['左右', '木'], 剑: ['左右', '刂'],
  箭: ['上下', '⺮'], 炮: ['左右', '火'], 枪: ['左右', '木'], 杀: ['上下', '木'], 死: ['上下', '歹'],
  硝: ['左右', '石'], 炸: ['左右', '火'], 钞: ['左右', '钅'], 淫: ['左右', '氵'],
}
// 不适合拿来给孩子反复练的字：留在字库里，但不出题
const SKIP = new Set('淫赌毒杀死尸奸娼妓嫖')

const STRUCT: Record<string, string> = {
  独体结构: '独体', 左右结构: '左右', 左中右结构: '左中右', 上下结构: '上下', 上中下结构: '上中下',
  全包围结构: '全包围', 半包围结构: '半包围', 品字结构: '上下', 镶嵌结构: '独体', 穿插结构: '独体',
}
const STRUCT_COST: Record<string, number> = { 独体: 0, 左右: 2, 上下: 2, 左中右: 4, 上中下: 4, 半包围: 4, 全包围: 3 }

const problems: string[] = []
function build(c: string) {
  const names: string[] = cnchar.stroke(c, 'order', 'name')[0] ?? []
  const outline = require(`hanzi-writer-data/${c}.json`)
  const count = outline.strokes.length
  if (names.length !== count) problems.push(`${c} 笔画数不一致：${names.length}/${count}`)
  const info = cnchar.radical(c)[0]
  const radical = PATCH[c]?.[1] ?? info.radical
  const s = PATCH[c]?.[0] ?? (single.has(c) ? '独体' : STRUCT[info.struct])
  if (!s) problems.push(`${c} 结构未知：${info.struct}`)
  const rank = freq.get(c) ?? 8000
  const counts: Record<string, number> = {}
  for (const [i, n] of names.entries()) for (const t of strokeTypes(n, outline.medians[i])) counts[t] = (counts[t] ?? 0) + 1
  return {
    c, n: count, types: counts, struct: s ?? '独体', radical,
    pinyin: String(cnchar.spell(c, 'low', 'tone')),
    diff: Math.round((count + (STRUCT_COST[s] ?? 2) + Math.log2(rank) * 0.6) * 10) / 10,
    ...(SKIP.has(c) ? { skip: true } : {}),
  }
}

const byDiff = (a: { diff: number }, b: { diff: number }) => a.diff - b.diff
const baseSet = new Set(base)
// 出题顺序：基本字 300 → 字表一其余 → 字表二；每段内由易到难
const all = [
  ...base.map(build).sort(byDiff),
  ...one.filter(c => !baseSet.has(c)).map(build).sort(byDiff),
  ...two.filter(c => !baseSet.has(c)).map(build).sort(byDiff),
]
if (all.length !== 3500 || new Set(all.map(x => x.c)).size !== 3500) throw new Error(`字数不对：${all.length}`)
writeFileSync(join(root, 'data/chars.json'), '[\n' + all.map(x => JSON.stringify(x)).join(',\n') + '\n]\n')
console.log(`已写入 ${all.length} 字；需要留意 ${problems.length} 处`)
console.log(problems.join('\n'))
