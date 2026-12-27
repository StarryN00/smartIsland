// 每天的维护：备份、彻底清除过期的数据。由 tools/maintain.mts 调用
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { BACKUP_DAYS, KEEP_DAYS } from './auth.ts'
import { db, storageDir, tx } from './db.ts'

const DAY = 86_400_000, NAME = /^(\d{4}-\d{2}-\d{2})_\d{6}$/
export const backupDir = () => process.env.BACKUP_DIR || join(storageDir(), 'backup')
const p2 = (n: number) => String(n).padStart(2, '0')
const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` }
/** 已有的备份，从旧到新 */
export const backups = () => existsSync(backupDir()) ? readdirSync(backupDir()).filter(f => NAME.test(f)).sort() : []
export const backedUpToday = () => backups().at(-1)?.startsWith(day(Date.now())) ?? false

/** 照片存下后不会再改，所以能用硬链接就不占额外空间；备份放在别的硬盘时，和上一份备份链接 */
function keep(from: string, to: string, last: string | null) {
  try { if (last && statSync(last).size === statSync(from).size) { linkSync(last, to); return } } catch { /* 上一份里没有 */ }
  try { linkSync(from, to) } catch { copyFileSync(from, to) }
}
/** 备份数据库和照片，返回备份的目录。先写到临时目录，检查过再改名，所以看得到的备份都是完整的 */
export function backup(): string {
  const now = new Date(), dir = backupDir(), name = `${day(+now)}_${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}`
  const temp = join(dir, `.${name}.tmp`), last = backups().at(-1)
  mkdirSync(join(temp, 'photos'), { recursive: true, mode: 0o700 })
  try {
    db().prepare('VACUUM INTO ?').run(join(temp, 'data.db'))
    const copy = new DatabaseSync(join(temp, 'data.db'), { readOnly: true })
    try { if (Object.values(copy.prepare('PRAGMA quick_check').get()!)[0] !== 'ok') throw new Error('备份出来的数据库不完整') } finally { copy.close() }
    const photos = join(storageDir(), 'photos')
    for (const f of existsSync(photos) ? readdirSync(photos, { withFileTypes: true }) : []) if (f.isFile())
      try { keep(join(photos, f.name), join(temp, 'photos', f.name), last ? join(dir, last, 'photos', f.name) : null) }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e } // 刚好被删掉的照片
    renameSync(temp, join(dir, name))
  } catch (e) { rmSync(temp, { recursive: true, force: true }); throw e }
  return join(dir, name)
}

/** 删掉过期的备份，返回删了几份。只认自己起的名字；最新的一份总是留着 */
export function pruneBackups(): number {
  const first = day(Date.now() - (BACKUP_DAYS - 1) * DAY), old = backups().slice(0, -1).filter(f => f.slice(0, 10) < first)
  // 中途断电留下的半份备份，和搬旧书法数据之前自动存的备份
  const others = existsSync(backupDir()) ? readdirSync(backupDir()).filter(f => {
    const age = /^\.[\d_-]+\.tmp$/.test(f) ? 1 : /^before-migrate-.*\.db$/.test(f) ? KEEP_DAYS : null
    return age !== null && statSync(join(backupDir(), f)).mtimeMs < Date.now() - age * DAY
  }) : []
  for (const f of [...old, ...others]) rmSync(join(backupDir(), basename(f)), { recursive: true, force: true })
  return old.length
}

/** 彻底清除删除满 30 天的孩子和账户，各应用的数据由外键一起删掉。照片文件由各应用自己清 */
export function purge(): { kids: number; accounts: number } {
  const d = db(), before = new Date(Date.now() - KEEP_DAYS * DAY).toISOString(), now = new Date().toISOString()
  d.exec('PRAGMA secure_delete = ON') // 删掉的内容用零覆盖，不留在数据库文件里
  const done = tx(() => {
    const del = (sql: string, v: string) => Number(d.prepare(sql).run(v).changes)
    del('DELETE FROM sessions WHERE expires_at < ?', now)
    del('DELETE FROM login_attempts WHERE at < ?', new Date(Date.now() - DAY).toISOString())
    return { accounts: del('DELETE FROM accounts WHERE deleted_at < ?', before), kids: del('DELETE FROM kids WHERE deleted_at < ?', before) }
  })
  d.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  return done
}
