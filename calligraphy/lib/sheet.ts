// 字帖版式。同一份版式描述同时用来画 PDF（打印）和 SVG（测试、预览、范字图），
// 识别照片时也靠它知道每个格子在哪。单位都是毫米。
import { type Color, PDFDocument, rgb } from 'pdf-lib'
import { glyph, pen } from './glyph'
import type { Word } from './words'

export const PAGE = { w: 210, h: 297 }
export const MARK = { size: 7, inset: 8 }
/** 四个定位方块的中心：左上、右上、右下、左下 */
export const MARK_CENTERS: [number, number][] = [
  [MARK.inset + MARK.size / 2, MARK.inset + MARK.size / 2],
  [PAGE.w - MARK.inset - MARK.size / 2, MARK.inset + MARK.size / 2],
  [PAGE.w - MARK.inset - MARK.size / 2, PAGE.h - MARK.inset - MARK.size / 2],
  [MARK.inset + MARK.size / 2, PAGE.h - MARK.inset - MARK.size / 2],
]

/** 顶部编码条：4 位起始 + 12 位作业号 + 4 位页码 + 8 位校验 */
export const CODE = { bits: 28, cell: 5, h: 4, x: 35, y: MARK.inset + 1.5 }
const SYNC = [1, 0, 1, 1]
const toBits = (v: number, n: number) => Array.from({ length: n }, (_, i) => (v >> (n - 1 - i)) & 1)
const toNum = (b: number[]) => b.reduce((a, x) => a * 2 + x, 0)
function crc8(bits: number[]) {
  let r = 0x5a
  for (const b of bits) { const top = (r >> 7) ^ b; r = ((r << 1) & 255) ^ (top ? 0x07 : 0) }
  return r
}
export function encode(assignmentId: number, page: number): number[] {
  const body = [...toBits(assignmentId % 4096, 12), ...toBits(page, 4)]
  return [...SYNC, ...body, ...toBits(crc8(body), 8)]
}
export function decode(bits: number[]): { assignment: number; page: number } | null {
  const body = bits.slice(4, 20)
  if (SYNC.some((b, i) => bits[i] !== b) || toNum(bits.slice(20)) !== crc8(body)) return null
  return { assignment: toNum(body.slice(0, 12)), page: toNum(body.slice(12)) }
}

export interface SheetItem { id: number; char: string; stroke: number | null; word?: Word | null; warmup?: boolean }
export interface SheetInput {
  assignmentId: number; seq: number; nickname: string; date: string; focus: string[]
  grade: number; repeats: number; grid: 'tian' | 'mi'; items: SheetItem[]
}
export interface Cell { x: number; y: number; size: number }
export interface Row {
  item: SheetItem; model: Cell; trace: Cell[]; write: Cell[]
  /** 词语：先两格范字，再两格自己写。没有配词时是空的 */
  wordModel: Cell[]; wordWrite: Cell[]
}
/** 孩子自己写的格子，按从左到右的顺序。切照片时用 */
export const written = (r: Row) => [...r.write, ...r.wordWrite]

/** 低年级格子大，高年级格子小 */
const COLS: Record<number, number> = { 1: 10, 2: 10, 3: 12, 4: 12, 5: 13, 6: 13 }
const TOP = 42, BOTTOM = 276, GAP = 3.5, WIDTH = 184
const PINYIN = 8 // 拼音格的高度

/** 一行的排法和孩子平时的本子一样：范字、自己写几遍、词语范字、自己写词语 */
function makeRow(item: SheetItem, cols: number, repeats: number, x0: number, y: number, size: number, trace: boolean): Row {
  const at = (from: number, n: number) => Array.from({ length: n }, (_, k): Cell => ({ x: x0 + (from + k) * size, y, size }))
  const tail = item.word ? 4 : 0, room = cols - 1 - tail
  const write = item.warmup || !trace ? room : Math.min(repeats, room - 1), traced = room - write
  return {
    item, model: at(0, 1)[0], trace: at(1, traced), write: at(1 + traced, write),
    wordModel: at(cols - tail, tail / 2), wordWrite: at(cols - tail / 2, tail / 2),
  }
}

export function layout(s: Pick<SheetInput, 'grade' | 'repeats' | 'items'>): Row[][] {
  const cols = COLS[s.grade] ?? 12
  const size = Math.min(18, WIDTH / cols)
  const x0 = (PAGE.w - size * cols) / 2
  const pages: Row[][] = []
  let y = Infinity
  for (const item of s.items) {
    const head = item.word ? PINYIN : 0
    if (y + head + size > BOTTOM) { pages.push([]); y = TOP }
    pages[pages.length - 1].push(makeRow(item, cols, s.repeats, x0, y + head, size, true))
    y += head + size + GAP
  }
  return pages
}

type RGB = [number, number, number]
const INK: RGB = [0.1, 0.1, 0.12], RED: RGB = [0.82, 0.36, 0.3], PINK: RGB = [0.93, 0.7, 0.66]
const FAINT: RGB = [0.8, 0.8, 0.82], GREY: RGB = [0.4, 0.4, 0.42]

type Shape =
  | { t: 'rect'; x: number; y: number; w: number; h: number; fill?: RGB; stroke?: RGB }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; color: RGB; dash: boolean }
  | { t: 'path'; d: string; x: number; y: number; scale: number; color: RGB }

function cellShapes(c: Cell, grid: 'tian' | 'mi', border = RED, inner = PINK): Shape[] {
  const { x, y, size: s } = c, m = s / 2
  const l = (x1: number, y1: number, x2: number, y2: number): Shape => ({ t: 'line', x1, y1, x2, y2, color: inner, dash: true })
  return [
    l(x, y + m, x + s, y + m), l(x + m, y, x + m, y + s),
    ...(grid === 'mi' ? [l(x, y, x + s, y + s), l(x + s, y, x, y + s)] : []),
    { t: 'rect', x, y, w: s, h: s, stroke: border },
  ]
}

/** 把一个字画进格子；only 指定某一笔时，其余笔画变淡 */
function charShapes(char: string, c: Cell, color: RGB, only: number | null = null): Shape[] {
  const pad = c.size * 0.08, scale = (c.size - pad * 2) / 1024
  const g = glyph(char)
  if (!g) return []
  return g.strokes.map((d, i) => ({
    t: 'path' as const, d, x: c.x + pad, y: c.y + pad, scale, color: only === null || only === i ? color : FAINT,
  }))
}

/** 一行文字。直接用字形轮廓画，省去在 PDF 里内嵌中文字体 */
function textShapes(text: string, x: number, y: number, size: number, color: RGB): Shape[] {
  const out: Shape[] = []
  for (const ch of text) {
    const letter = pen(ch), han = letter ? null : glyph(ch)
    for (const d of letter ? [letter.d] : han?.strokes ?? []) out.push({ t: 'path', d, x, y, scale: size / 1024, color })
    x += size * (letter ? letter.w / 1024 : han ? 1.04 : 0.35)
  }
  return out
}

/** 拼音四线格，画在一行格子的上方；词语范字上面写好拼音，后面留给孩子写 */
function pinyinShapes(r: Row, h: number, border: RGB, inner: RGB, ink: RGB): Shape[] {
  const cells = [r.model, ...r.trace, ...r.write, ...r.wordModel, ...r.wordWrite]
  const { x, y: bottom, size } = r.model, y = bottom - h, right = x + size * cells.length
  const out: Shape[] = cells.map(c => ({ t: 'rect', x: c.x, y, w: size, h, stroke: border }))
  for (const k of [1, 2]) out.push({ t: 'line', x1: x, y1: y + h * k / 3, x2: right, y2: y + h * k / 3, color: inner, dash: true })
  r.wordModel.forEach((c, i) => {
    const text = r.item.word!.p[i] ?? '', em = [...text].reduce((t, ch) => t + (pen(ch)?.w ?? 0), 0) / 1024
    if (!em) return
    // 小写字母的主体刚好占中间一格；太长的音节缩小一点
    const fs = Math.min(h * 0.7, size * 0.94 / em)
    out.push(...textShapes(text, c.x + (size - em * fs) / 2, y + h * 2 / 3 - fs * 901 / 1024, fs, ink))
  })
  return out
}

function pageShapes(s: SheetInput, rows: Row[], page: number, total: number): Shape[] {
  const out: Shape[] = MARK_CENTERS.map(([x, y]) => ({
    t: 'rect', x: x - MARK.size / 2, y: y - MARK.size / 2, w: MARK.size, h: MARK.size, fill: [0, 0, 0],
  }))
  encode(s.assignmentId, page).forEach((b, i) => {
    if (b) out.push({ t: 'rect', x: CODE.x + i * CODE.cell, y: CODE.y, w: CODE.cell, h: CODE.h, fill: [0, 0, 0] })
  })
  out.push(...textShapes(`第 ${s.seq} 次练字`, 13, 21, 6.5, INK))
  out.push(...textShapes(`姓名 ${[...s.nickname].slice(0, 6).join('')}   日期 ${s.date}`, 100, 22, 4.6, GREY))
  const note = s.focus.length ? `这次重点 ${s.focus.join('  ')}` : '摸底练习  认真写就好'
  out.push(...textShapes(note, 13, 31.5, 4.6, RED))
  if (total > 1) out.push(...textShapes(`${page} / ${total}`, 180, 31.5, 4.6, GREY))
  for (const r of rows) {
    if (r.item.word) out.push(...pinyinShapes(r, PINYIN, RED, PINK, INK))
    for (const c of [r.model, ...r.trace, ...r.wordModel, ...written(r)]) out.push(...cellShapes(c, s.grid))
    out.push(...charShapes(r.item.char, r.model, INK, r.item.stroke))
    for (const c of r.trace) out.push(...charShapes(r.item.char, c, r.item.stroke === null ? [0.72, 0.72, 0.75] : [0.62, 0.62, 0.66], r.item.stroke))
    r.wordModel.forEach((c, i) => out.push(...charShapes([...r.item.word!.w][i], c, INK)))
  }
  out.push(...textShapes('写完后把整张纸拍下来，四个黑方块都要拍到', 52, 283, 4.2, GREY))
  return out
}

const css = (c: RGB) => `rgb(${c.map(v => Math.round(v * 255)).join(',')})`
function toSvg(shapes: Shape[], w: number, h: number, px: number): string {
  const body = shapes.map(s => {
    if (s.t === 'rect') return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.fill ? css(s.fill) : 'none'}"${s.stroke ? ` stroke="${css(s.stroke)}" stroke-width="0.3"` : ''}/>`
    if (s.t === 'line') return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${css(s.color)}" stroke-width="0.18" stroke-dasharray="1 0.8"/>`
    return `<path d="${s.d}" transform="translate(${s.x} ${s.y}) scale(${s.scale})" fill="${css(s.color)}"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * px}" height="${h * px}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`
}

export function sheetSvgs(s: SheetInput, px = 6): string[] {
  const pages = layout(s)
  return pages.map((rows, i) => toSvg(pageShapes(s, rows, i + 1, pages.length), PAGE.w, PAGE.h, px))
}

const LEAF: RGB = [0.42, 0.66, 0.5], MOSS: RGB = [0.62, 0.78, 0.67], PEN: RGB = [0.78, 0.16, 0.2]
/** 自备本子的写法示意：和常见的八列拼音田字格本一样，红字是范字，空格是要写的 */
export function notebookSvg(items: SheetItem[]): string {
  const size = 15, pin = 7, x0 = 0.3
  const shapes: Shape[] = []
  let y = 0.3
  for (const item of items) {
    const r = makeRow(item, 8, 0, x0, y + pin, size, false)
    shapes.push(...pinyinShapes(r, pin, LEAF, MOSS, PEN))
    for (const c of [r.model, ...r.wordModel, ...written(r)]) shapes.push(...cellShapes(c, 'tian', LEAF, MOSS))
    shapes.push(...charShapes(item.char, r.model, PEN, item.stroke))
    r.wordModel.forEach((c, i) => shapes.push(...charShapes([...item.word!.w][i], c, PEN)))
    y += pin + size
  }
  return toSvg(shapes, size * 8 + 0.6, y + 0.3, 5)
}

/** 单个范字格，给 AI 对照用 */
export function modelSvg(char: string, stroke: number | null, grid: 'tian' | 'mi', px: number): string {
  const c = { x: 0, y: 0, size: 20 }
  return toSvg([...cellShapes(c, grid), ...charShapes(char, c, INK, stroke)], 20, 20, px / 20)
}

export async function sheetPdf(s: SheetInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Calligraphy ${s.seq}`)
  const k = 72 / 25.4, H = PAGE.h * k
  const col = (c: RGB): Color => rgb(...c)
  const pages = layout(s)
  pages.forEach((rows, i) => {
    const p = doc.addPage([PAGE.w * k, H])
    for (const q of pageShapes(s, rows, i + 1, pages.length)) {
      if (q.t === 'rect') p.drawRectangle({
        x: q.x * k, y: H - (q.y + q.h) * k, width: q.w * k, height: q.h * k,
        ...(q.fill ? { color: col(q.fill) } : {}), ...(q.stroke ? { borderColor: col(q.stroke), borderWidth: 0.8 } : {}),
      })
      else if (q.t === 'line') p.drawLine({
        start: { x: q.x1 * k, y: H - q.y1 * k }, end: { x: q.x2 * k, y: H - q.y2 * k },
        thickness: 0.5, color: col(q.color), dashArray: [2.6, 2.2],
      })
      else p.drawSvgPath(q.d, { x: q.x * k, y: H - q.y * k, scale: q.scale * k, color: col(q.color), borderWidth: 0 })
    }
  })
  return doc.save()
}
