// 共用数据库。所有应用都通过这里打开同一个 SQLite 文件，规则见 tasks/architecture-portal.md 第 1 节
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

/** 共用数据目录。默认是仓库根目录下的 storage/（各应用都在自己的目录里启动，往上一层就是根目录） */
export const storageDir = () => process.env.STORAGE_DIR ?? join(/* turbopackIgnore: true */ process.cwd(), '..', 'storage')

/** 建平台表、补列。每个应用启动时都会调用，必须能重复执行。阶段 2 在这里加账户等表 */
export function migrate(_db: DatabaseSync) {}

// 开发时热更新会重复加载模块，把连接挂在全局上复用
const g = globalThis as unknown as { __islandDb?: DatabaseSync }
export function db(): DatabaseSync {
  if (!g.__islandDb) {
    const dir = storageDir()
    mkdirSync(dir, { recursive: true })
    const d = new DatabaseSync(join(dir, 'data.db'))
    // busy_timeout 要最先设：多个应用同时启动时，切换 WAL 也会抢锁
    d.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
    migrate(d)
    g.__islandDb = d
  }
  return g.__islandDb
}

/** 短写事务。里面不要做网络请求，也不能嵌套 */
export function tx<T>(fn: () => T): T {
  const d = db()
  d.exec('BEGIN IMMEDIATE')
  try { const r = fn(); d.exec('COMMIT'); return r } catch (e) { d.exec('ROLLBACK'); throw e }
}
