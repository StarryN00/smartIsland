import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { run } from './db'
import { STORAGE } from './db'
import { type Assignment, items, sheetInput } from './repo'
import { crop, load, locate } from './scan'
import { layout, written } from './sheet'

const dir = join(STORAGE, 'photos')
export const photoPath = (name: string) => join(dir, name)
export const readPhoto = (name: string) => (/^[\w-]+\.jpg$/.test(name) ? readFile(photoPath(name)) : Promise.reject(new Error('文件名不正确')))
/** 切出来的每一格的边长 */
export const CELL = 200

/**
 * 收下一张作业照片。认得出是本站字帖的，马上把每个字的抄写格切出来；
 * 认不出的当作自备本子，留给 AI 整页看
 */
export async function savePhoto(a: Assignment, input: Buffer): Promise<{ page: number | null }> {
  const raw = await load(input).catch(() => { throw new Error('这个文件不是能识别的图片，换一张试试') })
  if (Math.min(raw.w, raw.h) < 400) throw new Error('照片太小了，看不清字，请重新拍一张')
  const found = await locate(raw)
  if (found && found.assignment !== a.id % 4096) throw new Error('这张是另一次作业的字帖，请换成这次的')

  const name = `${a.id}-${randomUUID()}.jpg`
  await sharp(raw.data, { raw: { width: raw.w, height: raw.h, channels: 3 } }).jpeg({ quality: 85 }).toFile(photoPath(name))
  const rows = found ? layout(sheetInput(a))[found.page - 1] : undefined
  if (found && rows) {
    for (const row of rows) {
      const file = `${a.id}-${row.item.id}-${randomUUID()}.jpg`, cells = written(row)
      await sharp({ create: { width: CELL * cells.length, height: CELL, channels: 3, background: '#fff' } })
        .composite(cells.map((c, i) => ({ input: crop(raw, found, c, CELL), raw: { width: CELL, height: CELL, channels: 3 as const }, left: i * CELL, top: 0 })))
        .jpeg({ quality: 88 }).toFile(photoPath(file))
      saveCrop(a.id, row.item.id, file)
    }
  }
  run('INSERT INTO photos (assignment_id, file, page) VALUES (?,?,?)', a.id, name, rows ? found!.page : null)
  return { page: rows ? found!.page : null }
}

export const saveCrop = (assignmentId: number, itemId: number, file: string) =>
  run('INSERT OR REPLACE INTO crops (assignment_id, item_id, file) VALUES (?,?,?)', assignmentId, itemId, file)

/** 从自备本子的照片里，按 AI 指出的位置切出一个字 */
export async function cropBox(a: Assignment, itemId: number, photo: string, scale: number, box: number[]) {
  const { width = 0, height = 0 } = await sharp(photoPath(photo)).metadata()
  const [x1, y1, x2, y2] = box.map(v => v / scale)
  const pad = Math.max(x2 - x1, y2 - y1) * 0.12
  const left = Math.max(0, Math.round(x1 - pad)), top = Math.max(0, Math.round(y1 - pad))
  const w = Math.min(width - left, Math.round(x2 - x1 + pad * 2)), h = Math.min(height - top, Math.round(y2 - y1 + pad * 2))
  if (!(w > 20 && h > 20) || !items(a.id).some(i => i.id === itemId)) return
  const file = `${a.id}-${itemId}-${randomUUID()}.jpg`
  await sharp(photoPath(photo)).extract({ left, top, width: w, height: h }).resize({ height: CELL, width: CELL * 6, fit: 'inside' }).jpeg({ quality: 88 }).toFile(photoPath(file))
  saveCrop(a.id, itemId, file)
}
