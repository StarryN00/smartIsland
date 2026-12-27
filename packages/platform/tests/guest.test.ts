import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, test } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'island-'))
process.env.STORAGE_DIR = dir
delete process.env.GUEST_SECRET
const { readTrial, startTrial } = await import('../guest.ts')
const { PROJECTS, SUBJECTS } = await import('../registry.ts')
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const H = 3_600_000, t0 = 1_800_000_000_000

test('试玩满 3 天才到期', () => {
  const c = startTrial(t0)
  expect(readTrial(c, t0)).toMatchObject({ daysLeft: 3, expired: false })
  expect(readTrial(c, t0 + 25 * H)).toMatchObject({ daysLeft: 2, expired: false })
  expect(readTrial(c, t0 + 72 * H - 1)).toMatchObject({ daysLeft: 1, expired: false })
  expect(readTrial(c, t0 + 72 * H)).toMatchObject({ daysLeft: 0, expired: true })
})

test('改过的 Cookie 无效', () => {
  const [start, mac] = startTrial(t0).split('.')
  for (const bad of [undefined, '', start, `${Number(start) + 72 * H}.${mac}`, `${start}.${mac}x`, `${start}.${mac}.1`, `abc.${mac}`]) expect(readTrial(bad, t0)).toBeNull()
})

test('没设密钥时自动生成，只有自己能读', () => {
  startTrial()
  expect(readFileSync(join(dir, 'guest-secret'), 'utf8')).toHaveLength(43)
  expect(statSync(join(dir, 'guest-secret')).mode & 0o777).toBe(0o600)
})

test('注册表：编号不重复，每个项目都有所属科目', () => {
  expect(new Set(PROJECTS.map(p => p.id)).size).toBe(PROJECTS.length)
  for (const p of PROJECTS) expect(SUBJECTS.some(s => s.id === p.subject)).toBe(true)
})
