// 删除、恢复、彻底清除、备份、导出
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, afterEach, expect, test, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'island-'))
Object.assign(process.env, { STORAGE_DIR: dir, REGISTRATION: 'open' })
const A = await import('../auth.ts'), P = await import('../play.ts'), M = await import('../maintain.ts'), X = await import('../export.ts'), { all, db, migrate, one } = await import('../db.ts')
afterAll(() => { db().close(); rmSync(dir, { recursive: true, force: true }) })
afterEach(() => { vi.useRealTimers() })

const DAY = 86_400_000, today = new Date().toISOString().slice(0, 10)
const at = (days: number) => vi.useFakeTimers({ now: Date.now() + days * DAY, toFake: ['Date'] })
let n = 0
const family = async () => {
  const login = `m${++n}@b.cc`, token = await A.register({ login, password: 'password', consent: true }, `ip${n}`), s = A.sessionOf(token)!
  P.awardPoints(s.kid!.id, { id: 'sudoku', points: { perEvent: 200, perDay: 500 } }, { amount: 50, reason: '过关', key: `key-${n}-abcdef`, day: today })
  P.saveProgress(s.kid!.id, 'sudoku', 0, { game: { secret: `机密${n}` } })
  return { login, token, account: s.account.id, kid: s.kid!.id }
}
const rows = (kid: number) => ['point_events', 'daily_stats', 'progress'].map(t => one<{ n: number }>(`SELECT COUNT(*) n FROM ${t} WHERE kid_id = ?`, kid)!.n)

test('删除孩子：马上看不到，30 天内能恢复，数据还在', async () => {
  const f = await family(), other = await family(), second = A.addKid(f.account, { nickname: '小雨' })
  expect(() => A.deleteKid(other.account, f.kid)).toThrow('没有找到')
  A.deleteKid(f.account, f.kid)
  expect([A.kids(f.account).map(k => k.id), A.sessionOf(f.token)!.kid]).toEqual([[second], null])
  expect(() => A.selectKid(f.token, f.kid)).toThrow('没有找到')
  expect(() => A.deleteKid(f.account, second)).toThrow('至少要留一个')
  expect(A.deletedKids(f.account)).toMatchObject([{ id: f.kid, daysLeft: 30, points: 50 }])
  expect(() => A.restoreKid(other.account, f.kid)).toThrow('没有找到')
  at(29); M.purge()
  A.restoreKid(f.account, f.kid)
  expect([A.kids(f.account).length, rows(f.kid)]).toEqual([2, [1, 1, 1]])
})

test('恢复时也不能超过人数上限', async () => {
  const f = await family()
  for (let i = 1; i < A.MAX_KIDS; i++) A.addKid(f.account, { nickname: `孩子${i}` })
  A.deleteKid(f.account, f.kid); A.addKid(f.account, { nickname: '新来的' })
  expect(() => A.restoreKid(f.account, f.kid)).toThrow('放不下')
})

test('满 30 天彻底清除，内容不留在数据库文件里，编号不再给别人用', async () => {
  const f = await family(), keep = await family(), last = A.addKid(f.account, { nickname: '小雨' })
  P.saveProgress(last, 'sudoku', 0, { note: 'ERASE-ME-PLEASE' })
  A.deleteKid(f.account, last)
  at(31); expect(A.deletedKids(f.account)).toEqual([])
  expect(() => A.restoreKid(f.account, last)).toThrow('没有找到')
  expect(M.purge().kids).toBeGreaterThanOrEqual(1)
  expect([rows(last), rows(f.kid), rows(keep.kid)]).toEqual([[0, 0, 0], [1, 1, 1], [1, 1, 1]])
  for (const file of ['data.db', 'data.db-wal']) expect(readFileSync(join(dir, file)).includes('ERASE-ME-PLEASE')).toBe(false)
  expect(A.addKid(f.account, { nickname: '新来的' })).toBeGreaterThan(last)
})

test('删除账户：要密码，所有设备退出；能恢复，也能重新注册，两者不会混', async () => {
  const f = await family(), phone = await A.login({ login: f.login, password: 'password' }, 'phone')
  await expect(A.deleteAccount(f.token, '不对的密码', 'x')).rejects.toThrow('密码不对')
  expect(A.sessionOf(f.token)).not.toBeNull()
  await A.deleteAccount(f.token, 'password', 'x')
  expect([A.sessionOf(f.token), A.sessionOf(phone)]).toEqual([null, null])
  await expect(A.login({ login: f.login, password: 'password' }, 'y')).rejects.toThrow('账号或密码不对')
  A.restoreAccount(f.login)
  const back = await A.login({ login: f.login, password: 'password' }, 'z')
  expect(A.sessionOf(back)!.kid).toMatchObject({ id: f.kid, points: 50 })
  expect(() => A.restoreAccount(f.login)).toThrow('没有找到')
  await A.deleteAccount(back, 'password', 'z')
  const fresh = await A.register({ login: f.login, password: 'password2', consent: true }, 'again')
  expect(A.sessionOf(fresh)!.kid!.points).toBe(0)
  expect(() => A.restoreAccount(f.login)).toThrow('重新注册')
  at(31); expect(M.purge().accounts).toBe(1)
  expect([rows(f.kid), one('SELECT 1 FROM kids WHERE id = ?', f.kid)]).toEqual([[0, 0, 0], undefined])
  expect(one<{ n: number }>('SELECT COUNT(*) n FROM accounts WHERE login = ?', f.login)!.n).toBe(1)
})

test('导出只有自己家的，不含密码', async () => {
  const f = await family(), other = await family()
  const text = JSON.stringify(X.exportAccount(f.account)), d = JSON.parse(text)
  expect(d).toMatchObject({ account: { login: f.login }, kids: [{ points: 50, pointEvents: [{ amount: 50, reason: '过关' }], dailyStats: [{ day: today, points: 50 }], progress: [{ project: 'sudoku', data: { game: {} } }] }] })
  expect(text).not.toMatch(/scrypt|password|token/)
  expect(text).not.toContain(other.login)
  expect(X.download('聪明岛', d).headers.get('content-disposition')).toMatch(/^attachment; filename\*=UTF-8''[%\w.-]+\.json$/)
})

test('备份：能单独打开、照片齐全、不多占空间；只留最近 7 天，别的文件不动', async () => {
  const f = await family(), photos = join(dir, 'photos')
  mkdirSync(photos); writeFileSync(join(photos, 'a.jpg'), '照片')
  expect(M.backedUpToday()).toBe(false)
  const made = M.backup()
  expect([M.backedUpToday(), readdirSync(made).sort(), readFileSync(join(made, 'photos/a.jpg'), 'utf8')]).toEqual([true, ['data.db', 'photos'], '照片'])
  expect(statSync(join(made, 'photos/a.jpg')).ino).toBe(statSync(join(photos, 'a.jpg')).ino)
  const copy = new DatabaseSync(join(made, 'data.db'), { readOnly: true })
  expect({ ...copy.prepare('SELECT points FROM kids WHERE id = ?').get(f.kid) }).toEqual({ points: 50 }); copy.close()
  rmSync(join(photos, 'a.jpg')); expect(existsSync(join(made, 'photos/a.jpg'))).toBe(true) // 原图没了，备份还在

  const root = M.backupDir(), ago = (d: number) => `${new Date(Date.now() - d * DAY).toLocaleDateString('sv')}_030000`
  renameSync(made, join(root, ago(8)))
  for (const d of [7, 6, 1]) mkdirSync(join(root, ago(d)))
  mkdirSync(join(root, '我自己的')); mkdirSync(join(root, '.2020-01-01_000000.tmp')); writeFileSync(join(root, 'before-migrate-x.db'), ''); writeFileSync(join(root, 'before-migrate-y.db'), '')
  const old = new Date(Date.now() - 40 * DAY)
  utimesSync(join(root, '.2020-01-01_000000.tmp'), old, old); utimesSync(join(root, 'before-migrate-x.db'), old, old)
  expect(M.pruneBackups()).toBe(2)
  expect(readdirSync(root).sort()).toEqual([ago(6), ago(1), 'before-migrate-y.db', '我自己的'].sort())
  at(60); expect(M.pruneBackups()).toBe(1); expect(M.backups().length).toBe(1) // 很久没开机，也留着最新的一份
})

test('旧数据库会补上 deleted_at', () => {
  const d = new DatabaseSync(':memory:')
  d.exec('CREATE TABLE accounts (id INTEGER PRIMARY KEY, login TEXT NOT NULL UNIQUE, login_type TEXT NOT NULL, password_hash TEXT NOT NULL, consent_at TEXT NOT NULL, created_at TEXT NOT NULL, disabled_at TEXT)')
  migrate(d); migrate(d)
  expect({ ...d.prepare("SELECT COUNT(*) n FROM pragma_table_info('accounts') WHERE name = 'deleted_at'").get() }).toEqual({ n: 1 })
  expect(all('PRAGMA foreign_key_check')).toEqual([])
})
