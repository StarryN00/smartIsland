// 生成 data/words.json：给每个字配两字词。来源《义务教育常用词表（草案）》，分级 1–4 对应四个学段
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const chars: { c: string; pinyin: string; skip?: boolean }[] = JSON.parse(readFileSync(join(root, 'data/chars.json'), 'utf8'))
const ok = new Map(chars.filter(x => !x.skip).map(x => [x.c, x]))
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC')
const syllables = new Set(chars.map(x => plain(x.pinyin)))
syllables.add('de').add('le').add('zhe')

/** 把连写的拼音拆成两个音节；拆不准的词不要 */
function split(py: string, word: string): [string, string] | null {
  const s = py.toLowerCase().replace(/ɑ/g, 'a').replace(/ɡ/g, 'g')
  const parts = s.split(/[·\/’'\s-]+/).filter(Boolean)
  if (parts.length === 2) return [parts[0], parts[1]]
  if (parts.length !== 1) return null
  const cuts = [...s].map((_, i) => i).filter(i => i && syllables.has(plain(s.slice(0, i))) && syllables.has(plain(s.slice(i))))
  const cut = cuts.length === 1 ? cuts[0] : cuts.find(i => plain(s.slice(0, i)) === plain(ok.get(word[0])!.pinyin))
  return cut ? [s.slice(0, cut), s.slice(cut)] : null
}

const best = new Map<string, { w: string; p: [string, string]; g: number }>()
for (const line of readFileSync(join(root, 'data/source/words.tsv'), 'utf8').split('\n').slice(1)) {
  const [w, py, , level] = line.split('\t')
  if ([...(w ?? '')].length !== 2 || ![...w].every(c => ok.has(c))) continue
  const p = split(py, w), g = Number(level)
  if (p && !(best.get(w)?.g! <= g)) best.set(w, { w, p, g })
}
const list = [...best.values()].sort((a, b) => a.g - b.g)
writeFileSync(join(root, 'data/words.json'), '[\n' + list.map(x => JSON.stringify(x)).join(',\n') + '\n]\n')
console.log(`已写入 ${list.length} 个词`)
