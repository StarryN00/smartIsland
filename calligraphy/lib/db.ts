// 书法自己的表，和平台的表放在同一个数据库文件里
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { db as platformDb, storageDir } from '@island/platform/db'

export const photoDir = () => join(storageDir(), 'photos')

const SCHEMA = `
-- 昵称和年级在平台的 kids 表里，这里只放书法自己的设置
CREATE TABLE IF NOT EXISTS calligraphy_profiles (
  kid_id INTEGER PRIMARY KEY REFERENCES kids(id) ON DELETE CASCADE, literacy INTEGER NOT NULL,
  char_count INTEGER NOT NULL, repeats INTEGER NOT NULL, grid TEXT NOT NULL DEFAULT 'tian',
  warmup INTEGER NOT NULL DEFAULT 1, words INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY, kid_id INTEGER NOT NULL REFERENCES kids(id) ON DELETE CASCADE, seq INTEGER NOT NULL,
  kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'todo', focus TEXT NOT NULL,
  repeats INTEGER NOT NULL, grid TEXT NOT NULL, grade INTEGER NOT NULL,
  analysis_id INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')), done_at TEXT,
  UNIQUE (kid_id, seq)
);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY, assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL, char TEXT NOT NULL, kind TEXT NOT NULL, dim TEXT, stroke INTEGER, reason TEXT NOT NULL, word TEXT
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
  praise TEXT, problem TEXT, tip TEXT, best INTEGER, PRIMARY KEY (analysis_id, item_id)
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

const g = globalThis as unknown as { __calligraphyReady?: boolean }
/** 建表。迁移脚本也会调用，所以不在这里动正在批改的记录 */
export function migrateCalligraphy() {
  mkdirSync(photoDir(), { recursive: true })
  const d = platformDb()
  d.exec('BEGIN IMMEDIATE')
  try { d.exec(SCHEMA); d.exec('COMMIT') } catch (e) { d.exec('ROLLBACK'); throw e }
}
export function db() {
  if (!g.__calligraphyReady) {
    migrateCalligraphy()
    // 上次关机时还没批完的，标成失败，方便重新批
    platformDb().exec(`UPDATE analyses SET status = 'failed', error = '批改被中断了，请重新批改' WHERE status = 'running'`)
    g.__calligraphyReady = true
  }
  return platformDb()
}

type Param = string | number | null
export const all = <T>(sql: string, ...p: Param[]) => db().prepare(sql).all(...p) as T[]
export const one = <T>(sql: string, ...p: Param[]) => db().prepare(sql).get(...p) as T | undefined
export const run = (sql: string, ...p: Param[]) => Number(db().prepare(sql).run(...p).lastInsertRowid)

export function tx<T>(fn: () => T): T {
  const d = db()
  d.exec('BEGIN IMMEDIATE')
  try { const r = fn(); d.exec('COMMIT'); return r } catch (e) { d.exec('ROLLBACK'); throw e }
}
