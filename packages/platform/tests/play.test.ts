import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, expect, test, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'island-'))
Object.assign(process.env, { STORAGE_DIR: dir, REGISTRATION: 'open' })
const A = await import('../auth.ts'), P = await import('../play.ts'), { all, db, one, run } = await import('../db.ts')
afterAll(() => { db().close(); rmSync(dir, { recursive: true, force: true }) })
afterEach(() => { vi.useRealTimers() })

const today = new Date().toISOString().slice(0, 10), sudoku = { id: 'sudoku', points: { perEvent: 200, perDay: 500 } }
let n = 0
const newKid = async () => A.sessionOf(await A.register({ login: `k${++n}@b.cc`, password: 'password', consent: true }, `ip${n}`))!.kid!.id
const give = (kid: number, amount: unknown, key = `key-${++n}-abcdef`, day: unknown = today) => P.awardPoints(kid, sudoku, { amount, reason: '答对', key, day })
const total = (kid: number) => one<{ p: number; s: number; d: number }>(`SELECT points p, (SELECT COALESCE(SUM(amount),0) FROM point_events WHERE kid_id = k.id) s,
  (SELECT COALESCE(SUM(points),0) FROM daily_stats WHERE kid_id = k.id) d FROM kids k WHERE id = ?`, kid)
const pick = (s: Record<string, unknown>, p: number) => s.buddy === 'cat' && p >= 600 ? 'cat' : 'dou'

test('同一个 key 只加一次分；总分、账本、每日统计对得上', async () => {
  const kid = await newKid(), other = await newKid()
  expect([give(kid, 10, 'same-key-1'), give(kid, 10, 'same-key-1'), give(kid, 15)]).toEqual([10, 10, 25])
  expect(give(other, 10, 'same-key-1')).toBe(10) // 别的孩子不受影响
  expect(total(kid)).toEqual({ p: 25, s: 25, d: 25 })
})

test('超过单次、单日上限，或加得太快，都不加分', async () => {
  const kid = await newKid()
  for (const bad of [201, 0, -5, 1.5, '10', NaN, null]) expect(() => give(kid, bad)).toThrow('不正确')
  expect(() => give(kid, 10, 'x')).toThrow('编号')
  for (const day of ['2020-01-01', '2999-01-01', '乱写', 5]) expect(() => give(kid, 10, undefined, day)).toThrow('日期')
  give(kid, 200); give(kid, 200)
  // 换个日期也绕不过上限
  expect(() => give(kid, 200, undefined, new Date(Date.now() - 86_400_000).toISOString().slice(0, 10))).toThrow('上限')
  expect(total(kid)).toEqual({ p: 400, s: 400, d: 400 })
  const fast = await newKid()
  for (let i = 0; i < 60; i++) give(fast, 1)
  expect(() => give(fast, 1)).toThrow('太快')
  vi.useFakeTimers({ now: Date.now() + 61_000, toFake: ['Date'] })
  expect(give(fast, 1)).toBe(61)
})

test('时长按天累加，不合理的拒绝', async () => {
  const kid = await newKid()
  P.addTime(kid, 'sudoku', today, 60); P.addTime(kid, 'sudoku', today, 45)
  expect(() => P.addTime(kid, 'sudoku', today, 301)).toThrow('时长')
  expect(P.statsSince(kid, today)).toEqual([{ day: today, project: 'sudoku', points: 0, seconds: 105 }])
})

test('存档：版本对不上就不写，太大也不写', async () => {
  const kid = await newKid()
  expect(P.progressOf(kid, 'sudoku')).toBeNull()
  expect(P.saveProgress(kid, 'sudoku', 0, { game: { a: 1 } })).toBe(1)
  expect(P.saveProgress(kid, 'sudoku', 1, { game: { a: 2 } })).toBe(2)
  for (const rev of [0, 1, 3, '2', null]) expect(P.saveProgress(kid, 'sudoku', rev, { game: { a: 9 } })).toBeNull()
  expect(() => P.saveProgress(kid, 'sudoku', 2, { x: '字'.repeat(100_000) })).toThrow('太大')
  expect(() => P.saveProgress(kid, 'sudoku', 2, [])).toThrow('格式')
  P.patchSettings(kid, 'sudoku', { voice: false })
  expect(P.progressOf(kid, 'sudoku')).toEqual({ rev: 3, data: { game: { a: 2 }, settings: { voice: false } } })
})

test('伙伴要积分够了才能选', async () => {
  const kid = await newKid()
  expect(() => P.setBuddy(kid, { id: 'owl', need: 200 })).toThrow('还没认识')
  give(kid, 200); P.setBuddy(kid, { id: 'owl', need: 200 })
  expect(one('SELECT buddy FROM kids WHERE id = ?', kid)).toEqual({ buddy: 'owl' })
})

const legacy = { points: 640, buddy: 'cat', settings: { voice: false }, days: { '2026-12-01': { points: 640, seconds: 900 }, 坏的: 1 }, games: { sudoku: { levels: { a: { stars: 3 } } } } }
test('游客进度并入：积分、伙伴、存档、每日记录都在；只能发生一次', async () => {
  const kid = await newKid()
  P.patchSettings(kid, 'sudoku', { voice: true }) // 只动过声音开关，不算玩过
  expect(P.mergeLegacy(kid, legacy, pick)).toEqual({ merged: true, points: 640 })
  expect(P.progressOf(kid, 'sudoku')!.data).toEqual({ game: legacy.games.sudoku, settings: { voice: false } })
  expect(one('SELECT points, buddy FROM kids WHERE id = ?', kid)).toEqual({ points: 640, buddy: 'cat' })
  expect(total(kid)).toEqual({ p: 640, s: 640, d: 640 })
  expect(P.mergeLegacy(kid, legacy, pick).merged).toBe(false)
  expect(P.mergeLegacy(kid, { ...legacy, points: 9000 }, pick)).toEqual({ merged: false, points: 640 })
  expect(() => P.mergeLegacy(kid, { points: 'x' }, pick)).toThrow('格式')
  const big = await newKid()
  expect(P.mergeLegacy(big, { ...legacy, points: 1e9 }, pick).points).toBe(20_000)
})

test('家长确认覆盖：换成本机的存档，积分只增不减，旧存档留一份', async () => {
  const kid = await newKid()
  give(kid, 200); P.saveProgress(kid, 'sudoku', 0, { game: { levels: { old: {} } } })
  expect(P.mergeLegacy(kid, { ...legacy, points: 50 }, pick, true)).toEqual({ merged: true, points: 200 })
  expect(P.progressOf(kid, 'sudoku')).toMatchObject({ rev: 2, data: { game: legacy.games.sudoku } })
  expect(P.progressOf(kid, 'sudoku:replaced')!.data).toEqual({ game: { levels: { old: {} } } })
  expect(P.mergeLegacy(kid, legacy, pick, true).points).toBe(640)
  expect(total(kid)!.p).toBe(total(kid)!.s)
  expect(all('PRAGMA foreign_key_check')).toEqual([]); run('DELETE FROM login_attempts')
})
