// 从照片里找到字帖的四个定位方块，算出透视关系，把每个格子摆正切出来
import sharp from 'sharp'
import { CODE, MARK_CENTERS, type Cell, decode } from './sheet'

type P = [number, number]
export interface Raw { data: Buffer; w: number; h: number }
export interface Found { assignment: number; page: number; toPhoto: (x: number, y: number) => P }

export async function load(file: string | Buffer): Promise<Raw> {
  const { data, info } = await sharp(file).rotate().resize(3200, 3200, { fit: 'inside', withoutEnlargement: true })
    .removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  return { data, w: info.width, h: info.height }
}

/** 由四对点求透视变换（8 元一次方程组） */
export function homography(from: P[], to: P[]): (x: number, y: number) => P {
  const a: number[][] = []
  from.forEach(([x, y], i) => {
    const [u, v] = to[i]
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v])
  })
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r
    ;[a[c], a[p]] = [a[p], a[c]]
    for (let r = 0; r < 8; r++) if (r !== c) {
      const f = a[r][c] / a[c][c]
      for (let k = c; k < 9; k++) a[r][k] -= f * a[c][k]
    }
  }
  const h = a.map((r, i) => r[8] / r[i])
  return (x, y) => {
    const d = h[6] * x + h[7] * y + 1
    return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d]
  }
}

interface Blob { x: number; y: number; area: number }

/** 找出所有接近实心方块的黑色区域 */
function squares(g: Uint8Array, w: number, h: number): Blob[] {
  // 用积分图做局部阈值，照片有阴影也能分出黑色
  const sum = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) {
    row += g[y * w + x]
    sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row
  }
  const R = Math.round(Math.max(w, h) / 14)
  const dark = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R), y0 = Math.max(0, y - R), y1 = Math.min(h, y + R)
    const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0))
    dark[y * w + x] = g[y * w + x] < mean * 0.62 ? 1 : 0
  }
  const out: Blob[] = [], stack: number[] = []
  const min = (w * h) * 0.00012, max = (w * h) * 0.006
  for (let i = 0; i < dark.length; i++) {
    if (dark[i] !== 1) continue
    let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, touch = false
    stack.push(i); dark[i] = 2
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p - x) / w
      n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { touch = true; continue }
      for (const q of [p - 1, p + 1, p - w, p + w]) if (dark[q] === 1) { dark[q] = 2; stack.push(q) }
    }
    if (touch || n < min || n > max) continue
    const mx = sx / n, my = sy / n
    const a = sxx / n - mx * mx, b = syy / n - my * my, c = sxy / n - mx * my
    const d = Math.sqrt(((a - b) / 2) ** 2 + c * c), l1 = (a + b) / 2 + d, l2 = (a + b) / 2 - d
    // 实心方块：两个方向的方差接近，且面积 ≈ 12·√(λ1·λ2)，与旋转角度无关
    if (l2 <= 0 || l1 / l2 > 2.6) continue
    const solid = n / (12 * Math.sqrt(l1 * l2))
    if (solid > 0.86 && solid < 1.12) out.push({ x: mx, y: my, area: n })
  }
  return out.sort((p, q) => q.area - p.area).slice(0, 16)
}

export async function locate(raw: Raw): Promise<Found | null> {
  const k = Math.min(1, 1500 / Math.max(raw.w, raw.h))
  const w = Math.round(raw.w * k), h = Math.round(raw.h * k)
  const g = new Uint8Array(await sharp(raw.data, { raw: { width: raw.w, height: raw.h, channels: 3 } })
    .resize(w, h, { fit: 'fill' }).greyscale().toColourspace('b-w').raw().toBuffer())
  const s = squares(g, w, h)
  let best: (Found & { span: number }) | null = null
  for (let a = 0; a < s.length; a++) for (let b = a + 1; b < s.length; b++)
    for (let c = b + 1; c < s.length; c++) for (let d = c + 1; d < s.length; d++) {
      const q = [s[a], s[b], s[c], s[d]]
      if (q[0].area > q[3].area * 4) continue
      const cx = q.reduce((t, p) => t + p.x, 0) / 4, cy = q.reduce((t, p) => t + p.y, 0) / 4
      // 图像坐标 y 向下，角度递增就是顺时针，和「左上→右上→右下→左下」一致
      const o = [...q].sort((m, n) => Math.atan2(m.y - cy, m.x - cx) - Math.atan2(n.y - cy, n.x - cx))
      const span = Math.abs((o[2].x - o[0].x) * (o[3].y - o[1].y) - (o[3].x - o[1].x) * (o[2].y - o[0].y)) / 2
      if (span < w * h * 0.12 || (best && span <= best.span)) continue
      for (let r = 0; r < 4; r++) {
        const to = [0, 1, 2, 3].map(i => [o[(i + r) % 4].x, o[(i + r) % 4].y] as P)
        const f = homography(MARK_CENTERS, to)
        const code = readCode(g, w, h, f)
        if (code) best = { ...code, span, toPhoto: (x, y) => { const p = f(x, y); return [p[0] / k, p[1] / k] } }
      }
    }
  return best
}

function readCode(g: Uint8Array, w: number, h: number, f: (x: number, y: number) => P) {
  const v: number[] = []
  for (let i = 0; i < CODE.bits; i++) {
    let t = 0
    for (const dx of [0.35, 0.5, 0.65]) for (const dy of [0.35, 0.5, 0.65]) {
      const [x, y] = f(CODE.x + (i + dx) * CODE.cell, CODE.y + dy * CODE.h).map(Math.round)
      if (!(x >= 0 && y >= 0 && x < w && y < h)) return null
      t += g[y * w + x]
    }
    v.push(t / 9)
  }
  const lo = Math.min(...v), hi = Math.max(...v)
  if (hi - lo < 50) return null
  return decode(v.map(x => (x < (lo + hi) / 2 ? 1 : 0)))
}

/** 把一个格子摆正，输出 size×size 的 RGB 图。四周多带一点边，方便看出有没有出格 */
export function crop(raw: Raw, found: Found, cell: Cell, size: number): Buffer {
  const out = Buffer.alloc(size * size * 3)
  const m = cell.size * 0.06, span = cell.size + m * 2
  const { data, w, h } = raw
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const [px, py] = found.toPhoto(cell.x - m + ((i + 0.5) / size) * span, cell.y - m + ((j + 0.5) / size) * span)
    const x = Math.floor(px), y = Math.floor(py), fx = px - x, fy = py - y, o = (j * size + i) * 3
    if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) { out.fill(255, o, o + 3); continue }
    const p = (y * w + x) * 3, q = p + w * 3
    for (let c = 0; c < 3; c++) out[o + c] =
      (data[p + c] * (1 - fx) + data[p + 3 + c] * fx) * (1 - fy) + (data[q + c] * (1 - fx) + data[q + 3 + c] * fx) * fy
  }
  return out
}
