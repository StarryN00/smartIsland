// 共用数据库。所有应用都通过这里打开同一个 SQLite 文件，规则见 tasks/architecture-portal.md 第 1 节
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

/** 共用数据目录。默认是仓库根目录下的 storage/（各应用都在自己的目录里启动，往上一层就是根目录） */
export const storageDir = () => process.env.STORAGE_DIR ?? join(/* turbopackIgnore: true */ process.cwd(), '..', 'storage')

// 时间一律存 UTC 的 ISO 字符串
const SCHEMA = `
-- AUTOINCREMENT：彻底删除后编号不再给别人用，免得旧设备上没发完的进度记到新孩子头上
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT NOT NULL UNIQUE, login_type TEXT NOT NULL, password_hash TEXT NOT NULL,
  consent_at TEXT NOT NULL, created_at TEXT NOT NULL, disabled_at TEXT, deleted_at TEXT
);
CREATE TABLE IF NOT EXISTS kids (
  id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL, avatar TEXT NOT NULL, grade INTEGER, buddy TEXT NOT NULL DEFAULT 'dou',
  points INTEGER NOT NULL DEFAULT 0, settings TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS i_kids_account ON kids(account_id);
-- 会话：令牌本身只在 Cookie 里，这里只存它的哈希
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kid_id INTEGER REFERENCES kids(id) ON DELETE SET NULL, parent_until TEXT,
  created_at TEXT NOT NULL, last_seen TEXT NOT NULL, expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS i_sessions_account ON sessions(account_id);
CREATE TABLE IF NOT EXISTS login_attempts (id INTEGER PRIMARY KEY, login TEXT NOT NULL, ip TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS i_attempts ON login_attempts(at);
-- 积分账本：kids.points 等于这里的总和。idem_key 防止同一笔重复记
CREATE TABLE IF NOT EXISTS point_events (
  id INTEGER PRIMARY KEY, kid_id INTEGER NOT NULL REFERENCES kids(id) ON DELETE CASCADE, project TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0), reason TEXT NOT NULL, idem_key TEXT NOT NULL, created_at TEXT NOT NULL,
  UNIQUE (kid_id, idem_key)
);
CREATE INDEX IF NOT EXISTS i_points_recent ON point_events(kid_id, created_at);
-- day 是孩子所在地的日期，由浏览器给出
CREATE TABLE IF NOT EXISTS daily_stats (
  kid_id INTEGER NOT NULL REFERENCES kids(id) ON DELETE CASCADE, day TEXT NOT NULL, project TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kid_id, day, project)
);
-- 项目存档：内容由项目自己定，rev 每写一次加 1，用来发现两台设备同时改
CREATE TABLE IF NOT EXISTS progress (
  kid_id INTEGER NOT NULL REFERENCES kids(id) ON DELETE CASCADE, project TEXT NOT NULL, data TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY (kid_id, project)
);
`

/** 旧数据库缺这一列时补上 */
function add(d: DatabaseSync, table: string, column: string, type: string) {
  if (!d.prepare(`SELECT 1 FROM pragma_table_info('${table}') WHERE name = ?`).get(column)) d.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
}
/** 建平台表、补列。每个应用启动时都会调用，必须能重复执行 */
export function migrate(d: DatabaseSync) {
  // 整体放进写事务，几个应用同时启动时排队建表
  d.exec('BEGIN IMMEDIATE')
  try {
    d.exec(SCHEMA)
    add(d, 'accounts', 'deleted_at', 'TEXT')
    d.exec('COMMIT')
  } catch (e) { d.exec('ROLLBACK'); throw e }
}

/** 新数据库第一次切到 WAL 时，SQLite 遇到别的进程占用会立即报错，不理会 busy_timeout，所以自己重试 */
function useWal(d: DatabaseSync) {
  for (const end = Date.now() + 5000; ;) {
    try { d.exec('PRAGMA journal_mode = WAL'); return } catch (e) {
      if ((e as { errcode?: number }).errcode !== 5 || Date.now() > end) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
    }
  }
}

// 开发时热更新会重复加载模块，把连接挂在全局上复用
const g = globalThis as unknown as { __islandDb?: DatabaseSync }
export function db(): DatabaseSync {
  if (!g.__islandDb) {
    const dir = storageDir()
    mkdirSync(dir, { recursive: true })
    const d = new DatabaseSync(join(dir, 'data.db'))
    d.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;')
    useWal(d)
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

type Param = string | number | null
export const all = <T>(sql: string, ...p: Param[]) => db().prepare(sql).all(...p) as T[]
export const one = <T>(sql: string, ...p: Param[]) => db().prepare(sql).get(...p) as T | undefined
export const run = (sql: string, ...p: Param[]) => Number(db().prepare(sql).run(...p).lastInsertRowid)
