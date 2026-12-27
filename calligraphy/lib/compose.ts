import { type Char, fit, getChar, pool } from './chars'
import { DIM, type DimId } from './dims'
import { charHistory, dimProfile, type ScoreRow, weakest } from './profile'
import { type Word, wordFor } from './words'

export type ItemKind = 'warmup' | 'drill' | 'school' | 'weak' | 'review' | 'new' | 'diagnostic'
export interface NewItem { char: string; kind: ItemKind; dim: DimId | null; stroke: number | null; reason: string; word: Word | null }
export interface Plan { kind: 'diagnostic' | 'targeted'; focus: DimId[]; items: NewItem[] }

export interface ComposeInput {
  literacy: number
  count: number
  history: ScoreRow[]
  /** 以前每次作业用过的字，最近的在最前 */
  past: string[][]
  /** 家长指定的字，可以带词 */
  wanted?: { char: string; word: Word | null }[]
  warmup?: boolean
  words?: boolean
  random?: () => number
}

/** 真正在练的字；热身线条和专项笔画不算 */
export const isCharItem = (i: { kind: string }) => i.kind !== 'drill' && i.kind !== 'warmup'

const DIAGNOSTIC = 8 // 摸底要覆盖全部笔画和结构，少于 8 个字不够
const STROKES: DimId[] = ['heng', 'shu', 'pie', 'na', 'dian', 'ti', 'gou', 'zhe']
const GROUP: Record<Char['struct'], string> = {
  独体: '独体', 左右: '左右', 左中右: '左右', 上下: '上下', 上中下: '上下', 全包围: '包围', 半包围: '包围',
}
const WARMUP: [string, DimId, string][] = [
  ['横线', 'heng', '写平，空一样宽'], ['竖线', 'shu', '站直，空一样宽'],
  ['左斜', 'pie', '一笔到底，不要抖'], ['右斜', 'na', '一笔到底，不要抖'],
]
const item = (char: string, kind: ItemKind, dim: DimId | null, reason: string, word: Word | null = null): NewItem =>
  ({ char, kind, dim, stroke: null, reason, word })

/** 从排好序的候选里，在前几名中随机挑，既对路又不会每次都一样 */
function pick(list: Char[], n: number, random: () => number, top = 12): Char[] {
  const rest = [...list], out: Char[] = []
  while (out.length < n && rest.length) out.push(rest.splice(Math.floor(random() * Math.min(top, rest.length)), 1)[0])
  return out
}

/** 摸底：8 种基本笔画、4 类结构都要写到 */
function diagnostic({ literacy, count, random = Math.random }: ComposeInput, school: NewItem[]): Plan {
  const all = pool(literacy)
  const need = new Set<string>([...STROKES, '独体', '左右', '上下', '包围'])
  const cover = (x: Char) => {
    need.delete(GROUP[x.struct])
    STROKES.forEach(d => x.types[d] && need.delete(d))
  }
  const gain = (x: Char) =>
    (need.has(GROUP[x.struct]) ? 1.5 : 0) + STROKES.filter(d => need.has(d) && x.types[d]).length
  school.forEach(s => cover(getChar(s.char)!))
  const chosen: Char[] = [], given = new Set(school.map(s => s.char))
  const total = Math.max(count, DIAGNOSTIC) - school.length
  while (chosen.length < total || need.size) {
    // 先保证覆盖，再偏向笔画少的字；加一点随机，换一份时能换出不同的字
    const best = all.filter(x => !chosen.includes(x) && !given.has(x.c))
      .map(x => ({ x, v: gain(x) * 3 - x.n * 0.25 + random() })).sort((a, b) => b.v - a.v)[0]
    if (!best || (chosen.length >= total && !gain(best.x))) break
    chosen.push(best.x)
    cover(best.x)
  }
  chosen.sort((a, b) => a.n - b.n)
  return { kind: 'diagnostic', focus: [], items: [...school, ...chosen.map(x => item(x.c, 'diagnostic', null, '先看看你现在写得怎么样'))] }
}

export function compose(input: ComposeInput): Plan {
  const { literacy, count, history, past, wanted = [], warmup = false, words = false, random = Math.random } = input
  const school = wanted.map(w => item(w.char, 'school', null, '学校正在学的字', w.word ?? (words ? wordFor(w.char, literacy, random) : null)))
  if (!history.length) return diagnostic(input, school)

  const all = pool(literacy)
  const byChar = new Map(all.map(x => [x.c, x]))
  // 连着两次都写过的字，这次让它歇一歇
  const rest = new Set((past[0] ?? []).filter(c => past[1]?.includes(c)))
  const used = new Set<string>([...rest, ...school.map(s => s.char)])
  const seen = new Set(past.flat())
  const recent = new Set((past[0] ?? []))
  const items: NewItem[] = []
  const add = (x: Char, kind: ItemKind, dim: DimId | null, reason: string) => {
    used.add(x.c)
    items.push(item(x.c, kind, dim, reason))
  }

  // 指定的字先占名额，剩下的再按薄弱项安排
  const quota = Math.max(0, count - school.length)
  const focus = weakest(dimProfile(history)).map(d => d.dim)
  const reviewCount = Math.round(quota * 0.2)
  const newCount = Math.round(quota * 0.2)

  // 约 20% 复习：之前写得差的字
  const bad = charHistory(history).filter(h => h.score < 4 && byChar.has(h.char) && !used.has(h.char))
  for (const h of bad.slice(0, reviewCount)) add(byChar.get(h.char)!, 'review', null, '上次这个字还能写得更好')

  // 约 60% 针对薄弱维度，越弱分到的字越多
  const weakCount = quota - reviewCount - newCount
  const score = (x: Char, dim: DimId) =>
    fit(x, dim) - x.n * 0.015 - (recent.has(x.c) ? 0.5 : 0) - (seen.has(x.c) ? 0.1 : 0)
  if (focus.length) {
    const share = focus.map((_, i) => focus.length - i)
    const total = share.reduce((a, b) => a + b, 0)
    let left = weakCount
    focus.forEach((dim, i) => {
      const n = i === focus.length - 1 ? left : Math.min(left, Math.ceil(weakCount * share[i] / total))
      const list = all.filter(x => !used.has(x.c) && fit(x, dim) > 0)
        .sort((a, b) => score(b, dim) - score(a, dim))
      for (const x of pick(list, n, random)) { add(x, 'weak', dim, `练「${DIM[dim].name}」`); left-- }
    })
  }

  // 其余都用没练过的字补满；字池写完了就用以前的字
  const fresh = all.filter(x => !used.has(x.c) && !seen.has(x.c))
  for (const x of pick(fresh, quota - items.length, random, 20)) add(x, 'new', null, '认识一个新朋友')
  const old = all.filter(x => !used.has(x.c))
  for (const x of pick(old, quota - items.length, random, old.length)) add(x, 'review', null, '再练一练')

  const order: ItemKind[] = ['weak', 'review', 'new']
  items.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
  const chars = [...school, ...items]
  if (words) for (const i of chars) i.word ??= wordFor(i.char, literacy, random)

  const lead: NewItem[] = warmup ? WARMUP.map(([c, dim, why]) => item(c, 'warmup', dim, why)) : []
  if (focus.length) {
    const d = DIM[focus[0]]
    lead.push({ ...item(d.drill.char, 'drill', d.id, `先单独练「${d.name}」`), stroke: d.drill.stroke ?? null })
  }
  return { kind: 'targeted', focus, items: [...lead, ...chars] }
}
