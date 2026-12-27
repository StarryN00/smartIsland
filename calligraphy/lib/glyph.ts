import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Glyph { strokes: string[]; medians: [number, number][][] }

/**
 * 控笔线条：一格四条，和孩子平时热身的写法一样。
 * 做成和汉字一样的数据，字帖、动画、切格都能直接用
 */
export const CONTROL = ['横线', '竖线', '左斜', '右斜'] as const
function control(name: string): Glyph | null {
  const quad = [[0, 0], [512, 0], [0, 512], [512, 512]]
  const lines: [number, number][][] | null =
    name === '横线' ? [170, 400, 630, 860].map(y => [[170, y], [854, y - 14]])
    : name === '竖线' ? [170, 400, 630, 860].map(x => [[x, 170], [x, 854]])
    : name === '左斜' ? quad.map(([x, y]) => [[x + 440, y + 60], [x + 280, y + 290], [x + 60, y + 450]])
    : name === '右斜' ? quad.map(([x, y]) => [[x + 60, y + 60], [x + 220, y + 290], [x + 450, y + 450]])
    : null
  if (!lines) return null
  const R = 19 // 线条半宽，接近铅笔的粗细
  return {
    medians: lines,
    strokes: lines.map(p => {
      const a = p[0], b = p[p.length - 1], m = p[1] === b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : p[1]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len * R, ny = (b[0] - a[0]) / len * R
      const at = (q: number[], s: number) => `${(q[0] + nx * s).toFixed(1)} ${(q[1] + ny * s).toFixed(1)}`
      return `M${at(a, 1)}Q${at(m, 1)} ${at(b, 1)}L${at(b, -1)}Q${at(m, -1)} ${at(a, -1)}Z`
    }),
  }
}

let pens: Record<string, { w: number; d: string }> | undefined
/** 拼音字母和数字的字形，只用来印字帖上的文字。汉字一律用 glyph，保证范字和笔顺动画是同一个字体 */
export function pen(ch: string): { w: number; d: string } | null {
  pens ??= JSON.parse(readFileSync(join(/* turbopackIgnore: true */ process.cwd(), 'data/pen.json'), 'utf8')) as typeof pens
  return pens![ch] ?? null
}

let strokes: string | undefined
/** 笔顺数据包的位置。用工作区安装时，依赖可能在上一层的 node_modules 里 */
function strokesDir(): string {
  return strokes ??= ['.', '..'].map(up => join(/* turbopackIgnore: true */ process.cwd(), up, 'node_modules/hanzi-writer-data')).find(d => existsSync(d))
    ?? (() => { throw new Error('没有找到笔顺数据，请先运行 npm install') })()
}

const cache = new Map<string, Glyph | null>()

/** 读取一个字的笔顺轮廓。原始坐标 y 轴向上，这里统一翻成向下，范围 0–1024 */
export function glyph(char: string): Glyph | null {
  if (cache.has(char)) return cache.get(char)!
  const line = control(char)
  if (line) { cache.set(char, line); return line }
  const file = join(/* turbopackIgnore: true */ strokesDir(), `${char}.json`)
  let g: Glyph | null = null
  if ([...char].length === 1 && !/[./\\]/.test(char) && existsSync(file)) {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Glyph
    g = {
      strokes: raw.strokes.map(flip),
      medians: raw.medians.map(m => m.map(([x, y]) => [x, 900 - y])),
    }
  }
  cache.set(char, g)
  return g
}

function flip(path: string): string {
  let i = 0
  return path.replace(/[A-Za-z]|-?\d+(?:\.\d+)?/g, t => {
    if (/[A-Za-z]/.test(t)) { i = 0; return t }
    return i++ % 2 ? String(900 - Number(t)) : t
  })
}
