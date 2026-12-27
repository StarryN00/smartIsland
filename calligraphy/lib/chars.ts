import raw from '../data/chars.json'
import type { DimId } from './dims'

export interface Char {
  c: string
  n: number
  types: Partial<Record<DimId, number>>
  struct: '独体' | '左右' | '左中右' | '上下' | '上中下' | '全包围' | '半包围'
  radical: string
  pinyin: string
  diff: number
  skip?: boolean
}

/** 按出题顺序排好的 3500 字 */
export const CHARS = raw as Char[]
const byChar = new Map(CHARS.map(x => [x.c, x]))
export const getChar = (c: string) => byChar.get(c)

/** 各年级默认识字量（会写字数）。第一、二、三学段末分别是 800、1600、2500，单数年级取中间值 */
export const LITERACY: Record<number, number> = { 1: 300, 2: 800, 3: 1200, 4: 1600, 5: 2000, 6: 2500 }
export const GRADES = ['一', '二', '三', '四', '五', '六'].map((n, i) => ({ grade: i + 1, name: `${n}年级` }))

/** 识字量决定的字池：难度顺序的前 N 个字 */
export const pool = (literacy: number) => CHARS.slice(0, literacy).filter(x => !x.skip)

const parallel = (x: Char) => Math.max(x.types.heng ?? 0, x.types.shu ?? 0)

/** 一个字对练某个维度有多合适，0 表示不适合 */
export function fit(x: Char, dim: DimId): number {
  switch (dim) {
    case 'lr': return x.struct === '左右' ? 1 : x.struct === '左中右' ? 0.8 : 0
    case 'ud': return x.struct === '上下' ? 1 : x.struct === '上中下' ? 0.8 : 0
    case 'enclose': return x.struct === '全包围' ? 1 : x.struct === '半包围' ? 0.9 : 0
    case 'center': return x.struct === '独体' ? 1 : 0
    case 'spacing': return parallel(x) >= 3 ? parallel(x) / x.n : 0
    // 占格和整体跟具体的字关系不大，用笔画少的字练最清楚
    case 'position': case 'size': case 'consistency': case 'neat': return x.n >= 3 ? 3 / (x.n + 2) : 0
    default: return (x.types[dim] ?? 0) / x.n
  }
}

/** 这个字该评哪些维度：只评字里真的有的笔画和结构 */
export function dimsOf(x: Char): DimId[] {
  const strokes = (['heng', 'shu', 'pie', 'na', 'dian', 'ti', 'gou', 'zhe'] as DimId[]).filter(d => x.types[d])
  const struct: DimId[] = []
  if (fit(x, 'lr')) struct.push('lr')
  if (fit(x, 'ud')) struct.push('ud')
  if (fit(x, 'enclose')) struct.push('enclose')
  if (x.n > 1) struct.push('center')
  if (parallel(x) >= 3) struct.push('spacing')
  return [...strokes, ...struct, 'position', 'size']
}
