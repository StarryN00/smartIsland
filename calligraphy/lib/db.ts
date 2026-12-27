import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const STORAGE = process.env.CALLIGRAPHY_STORAGE ?? join(/* turbopackIgnore: true */ process.cwd(), 'storage')

const SCHEMA = `
CREATE TABLE IF NOT EXISTS children (
  id INTEGER PRIMARY KEY, nickname TEXT NOT NULL, grade INTEGER NOT NULL, literacy INTEGER NOT NULL,
  char_count INTEGER NOT NULL, repeats INTEGER NOT NULL, grid TEXT NOT NULL DEFAULT 'tian',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY, child_id INTEGER NOT NULL REFERENCES children(id), seq INTEGER NOT NULL,
  kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'todo', focus TEXT NOT NULL,
  repeats INTEGER NOT NULL, grid TEXT NOT NULL, grade INTEGER NOT NULL,
  analysis_id INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')), done_at TEXT,
  UNIQUE (child_id, seq)
);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY, assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL, char TEXT NOT NULL, kind TEXT NOT NULL, dim TEXT, stroke INTEGER, reason TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY, assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  file TEXT NOT NULL, page INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS crops (
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE, file TEXT NOT NULL, PRIMARY KEY (item_id)
);
CREATE TABLE IF NOT EXISTS analyses (
  id INTEGER PRIMARY KEY, assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  status TEXT NOT NULL, source TEXT NOT NULL, model TEXT, error TEXT, praise TEXT, raw TEXT,
  tokens_in INTEGER, tokens_out INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS evaluations (
  id INTEGER PRIMARY KEY, analysis_id INTEGER NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
  item_id INTEGER REFERENCES items(id) ON DELETE CASCADE, dim TEXT NOT NULL, score INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  analysis_id INTEGER NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  praise TEXT, problem TEXT, tip TEXT, PRIMARY KEY (analysis_id, item_id)
);
-- 修正日志：AI 原来怎么判、家长改成什么、为什么。以后的结果由后续作业的得分回看
CREATE TABLE IF NOT EXISTS corrections (
  id INTEGER PRIMARY KEY, analysis_id INTEGER NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
  item_id INTEGER, dim TEXT NOT NULL, old_score INTEGER NOT NULL, new_score INTEGER NOT NULL,
  reason TEXT NOT NULL, who TEXT NOT NULL, model TEXT, grade INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS i_items ON items(assignment_id);
CREATE INDEX IF NOT EXISTS i_eval ON evaluations(analysis_id);
`

// 开发时热更新会重复加载模块，把连接挂在全局上复用
const g = globalThis as unknown as { __calligraphyDb?: DatabaseSync }
export function db(): DatabaseSync {
  if (!g.__calligraphyDb) {
    mkdirSync(join(STORAGE, 'photos'), { recursive: true })
    const d = new DatabaseSync(join(STORAGE, 'data.db'))
    d.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
    d.exec(SCHEMA)
    // 旧数据库补上后来新增的列
    const add = (table: string, column: string, type: string) => {
      const has = (d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some(c => c.name === column)
      if (!has) d.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
    }
    add('children', 'warmup', 'INTEGER NOT NULL DEFAULT 1')
    add('children', 'words', 'INTEGER NOT NULL DEFAULT 1')
    add('items', 'word', 'TEXT')
    add('feedback', 'best', 'INTEGER')
    // 上次关机时还没批完的，标成失败，方便重新批
    d.exec(`UPDATE analyses SET status = 'failed', error = '批改被中断了，请重新批改' WHERE status = 'running'`)
    g.__calligraphyDb = d
  }
  return g.__calligraphyDb
}

type Param = string | number | null
export const all = <T>(sql: string, ...p: Param[]) => db().prepare(sql).all(...p) as T[]
export const one = <T>(sql: string, ...p: Param[]) => db().prepare(sql).get(...p) as T | undefined
export const run = (sql: string, ...p: Param[]) => Number(db().prepare(sql).run(...p).lastInsertRowid)

export function tx<T>(fn: () => T): T {
  db().exec('BEGIN IMMEDIATE')
  try { const r = fn(); db().exec('COMMIT'); return r } catch (e) { db().exec('ROLLBACK'); throw e }
}
