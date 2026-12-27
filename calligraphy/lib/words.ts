import raw from '../data/words.json'
import { CHARS } from './chars'

export interface Word { w: string; p: string[] }
const WORDS = raw as unknown as (Word & { g: number })[]
const index = new Map(CHARS.map((x, i) => [x.c, i]))
const byChar = new Map<string, (Word & { g: number })[]>()
for (const w of WORDS) for (const c of new Set(w.w)) byChar.set(c, [...(byChar.get(c) ?? []), w])

/** 「不」在第四声前读 bú，和课本的注音习惯一致 */
const sandhi = (w: string, p: string[]) => (w[0] === '不' && /[àèìòùǜ]/.test(p[1] ?? '') ? ['bú', ...p.slice(1)] : p)

/** 给一个字配个词：先挑低学段的，词里另一个字也要在孩子认识的范围内 */
export function wordFor(char: string, literacy: number, random: () => number): Word | null {
  // 一年级会写的字少，配词时放宽到前 800 字；字帖上有范字可以照着写
  const reach = Math.max(literacy, 800), level = literacy <= 800 ? 2 : literacy <= 1600 ? 3 : 4
  const fits = (byChar.get(char) ?? []).filter(x => x.g <= level && [...x.w].every(c => c === char || index.get(c)! < reach))
  if (!fits.length) return null
  // 多音字优先选和字卡上读音一样的词，例如「长」标的是 cháng，就不配「校长」
  const main = CHARS[index.get(char)!].pinyin
  const same = fits.filter(x => x.p[[...x.w].indexOf(char)] === main), from = same.length ? same : fits
  const easiest = from.filter(x => x.g === from[0].g)
  const { w, p } = easiest[Math.floor(random() * easiest.length)]
  return { w, p: sandhi(w, p) }
}

/** 家长自己写的词，词表里有就用词表的拼音，没有就按单字注音 */
export function lookup(w: string): Word {
  const hit = WORDS.find(x => x.w === w)
  return { w, p: sandhi(w, hit?.p ?? [...w].map(c => CHARS[index.get(c)!]?.pinyin ?? '')) }
}

/**
 * 读家长填的「学校在学的字」。单个字就练这个字；两个字算词，配给里面正在练的那个字，
 * 没有就练词的第一个字；三个字以上当作连着写的几个字
 */
export function parseWanted(text: string): { char: string; word: Word | null }[] {
  const tokens = text.match(/\p{Script=Han}+/gu) ?? []
  const missing = [...new Set(tokens.join(''))].filter(c => !index.has(c))
  if (missing.length) throw new Error(`字库里还没有这几个字：${missing.join('、')}`)
  const out = new Map<string, Word | null>()
  for (const t of tokens) if ([...t].length !== 2) for (const c of t) out.set(c, null)
  for (const t of tokens) if ([...t].length === 2) {
    const c = [...t].find(x => out.has(x) && !out.get(x)) ?? [...t][0]
    if (!out.get(c)) out.set(c, lookup(t))
  }
  if (out.size > 12) throw new Error('一次最多填 12 个字')
  return [...out].map(([char, word]) => ({ char, word }))
}
