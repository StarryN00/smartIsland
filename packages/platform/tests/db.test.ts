import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, test } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'island-'))
process.env.STORAGE_DIR = dir
const { db, migrate, tx } = await import('../db.ts')
afterAll(() => { db().close(); rmSync(dir, { recursive: true, force: true }) })

test('打开时设好 WAL、外键和等待时间，migrate 能重复执行', () => {
  const get = (k: string) => Object.values(db().prepare(`PRAGMA ${k}`).get()!)[0]
  expect([get('journal_mode'), get('foreign_keys'), get('busy_timeout')]).toEqual(['wal', 1, 5000])
  migrate(db()); migrate(db())
})

test('事务出错时整体撤销', () => {
  db().exec('CREATE TABLE t (n INTEGER)')
  tx(() => db().exec('INSERT INTO t VALUES (1)'))
  expect(() => tx(() => { db().exec('INSERT INTO t VALUES (2)'); throw new Error('中断') })).toThrow('中断')
  expect(db().prepare('SELECT n FROM t').all()).toEqual([{ n: 1 }])
})
