// 清理没有任何记录在用的照片：孩子被彻底删除后留下的，和重新切图后换下来的
import { readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { db } from '@island/platform/db'
import { migrateCalligraphy, photoDir } from './db.ts'

/** 只动本应用自己起的文件名；一天内的不动，可能正在写入 */
export function sweepPhotos(): number {
  migrateCalligraphy()
  const old = readdirSync(photoDir()).filter(f => /^\d+-(\d+-)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$/.test(f) && statSync(join(photoDir(), f)).mtimeMs < Date.now() - 86_400_000)
  const used = new Set((db().prepare('SELECT file FROM photos UNION SELECT file FROM crops').all() as { file: string }[]).map(r => r.file))
  const gone = old.filter(f => !used.has(f))
  for (const f of gone) rmSync(join(photoDir(), f), { force: true })
  return gone.length
}
