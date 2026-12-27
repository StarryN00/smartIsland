import { expect, test } from 'vitest'
import { CHARS, dimsOf, fit, getChar, LITERACY, pool } from '@/lib/chars'
import { compose } from '@/lib/compose'
import { lookup, parseWanted, wordFor } from '@/lib/words'
import { pen } from '@/lib/glyph'
import { DIMS, type DimId } from '@/lib/dims'
import { glyph } from '@/lib/glyph'
import { charHistory, dimProfile, type ScoreRow, weakest } from '@/lib/profile'

const STROKES: DimId[] = ['heng', 'shu', 'pie', 'na', 'dian', 'ti', 'gou', 'zhe']
const rows = (seq: number, char: string, s: Partial<Record<DimId, number>>): ScoreRow[] =>
  Object.entries(s).map(([dim, score]) => ({ seq, char, dim: dim as DimId, score: score! }))
// 固定随机数，结果可重复
const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647 }

test('字库：3500 字不重复，笔画数和字形一致', () => {
  expect(new Set(CHARS.map(c => c.c)).size).toBe(3500)
  for (const c of CHARS) expect(glyph(c.c)?.strokes.length, c.c).toBe(c.n)
})

test('专项练习指定的那一笔确实是对应笔画', () => {
  for (const d of DIMS) {
    expect(glyph(d.drill.char), d.name).not.toBeNull()
    if (d.drill.stroke !== undefined) expect(getChar(d.drill.char)!.types[d.id], d.name).toBeGreaterThan(0)
  }
})

test('字里没有的笔画不参与评分', () => {
  expect(dimsOf(getChar('十')!)).not.toContain('na')
  expect(dimsOf(getChar('林')!)).toContain('lr')
})

test('摸底作业覆盖 8 种笔画和至少 4 类结构，且不超出识字量', () => {
  for (const grade of [1, 2, 3, 4, 5, 6]) for (let seed = 1; seed < 20; seed++) {
    const p = compose({ literacy: LITERACY[grade], count: 8, history: [], past: [], random: seeded(seed) })
    expect(p.kind).toBe('diagnostic')
    const cs = p.items.map(i => getChar(i.char)!)
    expect(new Set(cs.map(c => c.c)).size).toBe(8)
    for (const s of STROKES) expect(cs.some(c => c.types[s]), `${grade}年级缺 ${s}`).toBe(true)
    const g = new Set(cs.map(c => ({ 左中右: '左右', 上中下: '上下', 全包围: '包围', 半包围: '包围' } as Record<string, string>)[c.struct] ?? c.struct))
    expect(g.size).toBe(4)
    const ok = new Set(pool(LITERACY[grade]).map(c => c.c))
    expect(cs.every(c => ok.has(c.c))).toBe(true)
  }
})

test('薄弱项：旧成绩逐次打折，改正后会退出', () => {
  const bad = rows(1, '人', { na: 1 })
  expect(dimProfile(bad)[0].score).toBe(1)
  const two = dimProfile([...bad, ...rows(2, '大', { na: 5 })])[0]
  expect(two.score).toBeCloseTo((1 * 0.7 + 5) / 1.7)
  const fixed = [bad, ...[2, 3, 4].map(i => rows(i, '大', { na: 5 }))].flat()
  expect(weakest(dimProfile(fixed)).length).toBe(0)
})

test('字的历史以最近一次为准', () => {
  expect(charHistory([...rows(1, '人', { na: 1 }), ...rows(2, '人', { na: 5 })])).toEqual([{ char: '人', seq: 2, score: 5 }])
})

test('针对性作业：比例、专项和选字都对', () => {
  const history = [...rows(1, '人', { na: 1, pie: 4, center: 5 }), ...rows(1, '明', { lr: 2, shu: 5 }), ...rows(1, '口', { zhe: 5, size: 2 })]
  const p = compose({ literacy: 800, count: 10, history, past: [[...'人明口']], random: seeded(7) })
  expect(p.focus).toEqual(['na', 'lr', 'size'])
  expect(p.items[0]).toMatchObject({ kind: 'drill', char: '人', stroke: 1 })
  const n = (k: string) => p.items.filter(i => i.kind === k).length
  expect([n('weak'), n('review'), n('new')]).toEqual([6, 2, 2])
  for (const i of p.items) if (i.kind === 'weak') expect(fit(getChar(i.char)!, i.dim!)).toBeGreaterThan(0)
  const chars = p.items.filter(i => i.kind !== 'drill').map(i => i.char)
  expect(new Set(chars).size).toBe(10)
})

test('连着写过两次的字，第三次不会再出现', () => {
  const history = [...rows(1, '人', { na: 1 }), ...rows(2, '人', { na: 1 })]
  for (let s = 1; s < 40; s++) {
    const p = compose({ literacy: 300, count: 12, history, past: [['人', '大'], ['人', '大']], random: seeded(s) })
    expect(p.items.filter(i => i.kind !== 'drill').some(i => '人大'.includes(i.char))).toBe(false)
  }
})

test('没有薄弱项时也能出满题', () => {
  const p = compose({ literacy: 300, count: 8, history: rows(1, '人', { na: 5 }), past: [['人']], random: seeded(3) })
  expect(p.focus).toEqual([])
  expect(p.items.length).toBe(8)
})

test('拼音里的每个字母都有字形', () => {
  for (const c of CHARS) {
    for (const l of c.pinyin) expect(pen(l), `${c.c} ${c.pinyin}`).not.toBeNull()
  }
})

test('配词：词里有这个字，另一个字不超纲，拼音是两个音节', () => {
  let hit = 0
  for (const x of pool(300)) {
    const w = wordFor(x.c, 300, seeded(5))
    if (!w) continue
    hit++
    expect(w.w).toContain(x.c)
    expect(w.p.length).toBe(2)
    for (const c of w.w) expect(CHARS.findIndex(y => y.c === c)).toBeLessThan(800)
  }
  expect(hit).toBeGreaterThan(230)
  expect(wordFor('长', 300, seeded(1))!.p).toContain('cháng')
  expect(lookup('不在').p).toEqual(['bú', 'zài'])
  expect(lookup('我的').p).toEqual(['wǒ', 'de'])
  expect(lookup('左手')).toEqual({ w: '左手', p: ['zuǒ', 'shǒu'] })
})

test('读懂家长填的字和词', () => {
  expect(parseWanted('  ')).toEqual([])
  expect(parseWanted('春、冬，吹 花').map(x => x.char)).toEqual(['春', '冬', '吹', '花'])
  expect(parseWanted('在 不在').map(x => [x.char, x.word?.w])).toEqual([['在', '不在']])
  expect(parseWanted('左手').map(x => [x.char, x.word?.w])).toEqual([['左', '左手']])
})

test('指定的字算在总数里，薄弱项照样安排；热身排在最前', () => {
  const p = compose({ literacy: 800, count: 8, history: rows(1, '人', { na: 1 }), past: [['人']], random: seeded(9), warmup: true, words: true, wanted: parseWanted('春 冬 吹 花') })
  expect(p.items.slice(0, 9).map(i => i.kind)).toEqual(['warmup', 'warmup', 'warmup', 'warmup', 'drill', 'school', 'school', 'school', 'school'])
  expect(p.items.length).toBe(13)
  expect(p.items.some(i => i.kind === 'weak' && i.dim === 'na')).toBe(true)
})
