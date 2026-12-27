import sharp from 'sharp'
import { expect, test } from 'vitest'
import { crop, homography, load, locate } from '@/lib/scan'
import { decode, encode, layout, notebookSvg, written, MARK_CENTERS, PAGE, sheetPdf, sheetSvgs, type SheetInput } from '@/lib/sheet'

const input: SheetInput = {
  assignmentId: 1234, seq: 12, nickname: '小明', date: '2026-12-26', focus: ['捺', '左右比例'], grade: 1, repeats: 5, grid: 'tian',
  items: [...'人大天文木本林什明'].map((char, i) => ({ id: i + 1, char, stroke: i === 0 ? 1 : null })),
}

/** 模拟拍照：把页面按四个角的位置斜着贴到灰色桌面上，再加阴影 */
async function shoot(svg: string, corners: [number, number][], W: number, H: number) {
  const { data, info } = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const back = homography(corners, [[0, 0], [info.width, 0], [info.width, info.height], [0, info.height]])
  const out = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = back(x, y).map(Math.floor), o = (y * W + x) * 3
    const shade = 0.55 + 0.4 * (x / W)
    const inside = u >= 0 && v >= 0 && u < info.width && v < info.height
    for (let c = 0; c < 3; c++) out[o + c] = (inside ? data[(v * info.width + u) * 3 + c] : [120, 95, 70][c]) * shade
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 80 }).toBuffer()
}

test('编码条能还原，错一位会被发现', () => {
  const bits = encode(1234, 2)
  expect(decode(bits)).toEqual({ assignment: 1234, page: 2 })
  for (let i = 0; i < bits.length; i++) expect(decode(bits.map((b, k) => (k === i ? 1 - b : b)))).toBeNull()
})

test('版式：格子都在页内，抄写格数等于设定的遍数', () => {
  for (const grade of [1, 2, 3, 4, 5, 6]) for (const repeats of [3, 5, 8]) {
    const pages = layout({ ...input, grade, repeats, items: Array.from({ length: 21 }, (_, i) => input.items[i % 9]) })
    expect(pages.flat().length).toBe(21)
    for (const r of pages.flat()) {
      expect(r.write.length).toBe(repeats)
      expect(r.trace.length).toBeGreaterThan(0)
      const last = r.write[repeats - 1]
      expect(last.x + last.size).toBeLessThan(PAGE.w - 8)
      expect(last.y + last.size).toBeLessThan(MARK_CENTERS[2][1] - 3.5)
    }
  }
})

test('有词语时：词语范字两格、自己写两格，上方留出拼音格', () => {
  for (const grade of [1, 3, 6]) for (const repeats of [3, 5, 8]) {
    const items = Array.from({ length: 13 }, (_, i) => i < 4
      ? { id: i, char: '横线', stroke: null, warmup: true } : { id: i, char: '左', stroke: null, word: { w: '左手', p: ['zuǒ', 'shǒu'] } })
    const rows = layout({ grade, repeats, items }).map(p => { p.forEach((r, i) => { if (i && r.item.word) expect(r.model.y - p[i - 1].model.y - r.model.size).toBeGreaterThan(8) }); return p }).flat()
    expect(rows.length).toBe(13)
    for (const r of rows) {
      const cells = [r.model, ...r.trace, ...r.write, ...r.wordModel, ...r.wordWrite]
      cells.forEach((c, i) => expect(c.x).toBeCloseTo(r.model.x + i * c.size))
      expect(cells.at(-1)!.x + r.model.size).toBeLessThan(PAGE.w - 8)
      expect(r.model.y + r.model.size).toBeLessThanOrEqual(276)
      expect(r.wordModel.length).toBe(r.item.word ? 2 : 0)
      expect(written(r).length).toBeGreaterThanOrEqual(3)
    }
    expect(notebookSvg(items)).not.toContain('NaN')
  }
})

test('PDF 能生成', async () => {
  const pdf = await sheetPdf(input)
  expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe('%PDF-')
})

const shots: [string, [number, number][], number, number][] = [
  ['正着拍', [[150, 120], [1650, 130], [1660, 2250], [140, 2240]], 1800, 2400],
  ['斜着拍', [[320, 260], [1500, 140], [1700, 2200], [110, 2050]], 1800, 2400],
  ['横过来拍', [[2250, 160], [2230, 1640], [130, 1660], [150, 140]], 2400, 1800],
]
test.each(shots)('%s也能找到定位方块并切准格子', async (_, corners, W, H) => {
  const photo = await load(await shoot(sheetSvgs(input)[0], corners, W, H))
  const found = await locate(photo)
  expect(found).toMatchObject({ assignment: 1234, page: 1 })
  // 和真实位置比，误差不超过 0.6 毫米
  const real = homography([[0, 0], [PAGE.w, 0], [PAGE.w, PAGE.h], [0, PAGE.h]], corners)
  const mm = Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]) / PAGE.w
  for (const [x, y] of [[20, 50], [190, 50], [105, 150], [20, 270], [190, 270]]) {
    const [a, b] = found!.toPhoto(x, y), [c, d] = real(x, y)
    expect(Math.hypot(a - c, b - d) / mm).toBeLessThan(0.6)
  }
  expect(crop(photo, found!, layout(input)[0][0].model, 100).length).toBe(30000)
})

test('不是字帖的照片返回 null', async () => {
  const plain = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#ddd' } }).jpeg().toBuffer()
  expect(await locate(await load(plain))).toBeNull()
})
