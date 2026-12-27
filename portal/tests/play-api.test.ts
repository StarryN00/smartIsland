// 接口的身份核对、并入和启动信息。用真的数据库，只替换 Cookie
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'portal-'))
Object.assign(process.env, { STORAGE_DIR: dir, REGISTRATION: 'open' })
let cookie: string | undefined
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => k === 'island_sid' && cookie ? { value: cookie } : undefined }), headers: async () => new Headers() }))
vi.mock('react', async o => ({ ...await o<typeof import('react')>(), cache: (f: unknown) => f }))
const A = await import('@island/platform/auth'), P = await import('@island/platform/play'), { db } = await import('@island/platform/db')
const points = await import('@/app/api/play/points/route'), progress = await import('@/app/api/play/progress/route'), time = await import('@/app/api/play/time/route')
const buddy = await import('@/app/api/play/buddy/route'), merge = await import('@/app/api/guest/merge/route'), boot = await import('@/app/api/play/boot.js/route')
afterAll(() => { db().close(); rmSync(dir, { recursive: true, force: true }) })

let n = 0, kid = 0
beforeEach(async () => { cookie = await A.register({ login: `u${++n}@b.cc`, password: 'password', consent: true }, `ip${n}`); kid = A.sessionOf(cookie)!.kid!.id })
const day = new Date().toISOString().slice(0, 10)
const req = (body: object, origin = 'http://island.test') => new Request('http://island.test/x', { method: 'POST', headers: { origin, host: 'island.test' }, body: JSON.stringify({ project: 'sudoku', kid, ...body }) })
const event = (key: string, more = {}) => ({ amount: 200, reason: '过关', key, day, ...more })
const bootJs = async () => { const w = {} as { __ISLAND_BOOT__?: any }; new Function('window', 'location', await (await boot.GET(new Request('http://x/boot.js?project=sudoku'))).text())(w, { replace() {} }); return w.__ISLAND_BOOT__ }

test('同一个孩子在两台设备上登录，积分、伙伴、进度一致', async () => {
  const first = cookie!
  await points.POST(req(event('event-0001'))); await points.POST(req(event('event-0001')))
  expect(await (await progress.PUT(req({ rev: 0, data: { game: { levels: { a: { stars: 3 } }, note: '</script><b>' } } }))).json()).toEqual({ rev: 1 })
  expect((await buddy.POST(req({ buddy: 'owl' }))).status).toBe(200)
  await time.POST(req({ day, seconds: 60 }))
  cookie = await A.login({ login: `u${n}@b.cc`, password: 'password' }, 'x')
  expect(cookie).not.toBe(first)
  expect(await bootJs()).toMatchObject({ mode: 'kid', kid: { id: kid, points: 200, buddy: 'owl' }, rev: 1, progress: { game: { levels: { a: { stars: 3 } }, note: '</script><b>' } } })
  expect(await (await boot.GET(new Request('http://x/boot.js?project=sudoku'))).text()).not.toContain('</script>')
  const late = await progress.PUT(req({ rev: 0, data: { game: {} } }))
  expect([late.status, await late.json()]).toMatchObject([409, { reason: 'rev', rev: 1 }])
})

test('没登录、别的网站、换了孩子、别人家的孩子，都写不进去', async () => {
  const mine = kid, theirs = A.sessionOf(await A.register({ login: `z${n}@b.cc`, password: 'password', consent: true }, `z${n}`))!.kid!.id
  const all = [() => points.POST(req(event('event-0002'))), () => progress.PUT(req({ rev: 0, data: {} })), () => time.POST(req({ day, seconds: 9 })), () => buddy.POST(req({ buddy: 'dou' })), () => merge.POST(req({ legacy: { points: 5, games: {} } }))]
  kid = theirs
  for (const f of all) { const r = await f(); expect([r.status, (await r.json()).reason]).toEqual([409, 'kid']) }
  kid = mine
  expect((await points.POST(req(event('event-0003'), 'http://evil.test'))).status).toBe(403)
  cookie = undefined
  for (const f of all) expect((await f()).status).toBe(401)
  expect([P.untouched(mine), P.untouched(theirs), P.progressOf(theirs, 'sudoku')]).toEqual([true, true, null])
})

test('超过上限、格式不对、没认识的伙伴，会被拒绝', async () => {
  expect((await points.POST(req(event('event-0004', { amount: 201 })))).status).toBe(422)
  expect((await buddy.POST(req({ buddy: 'ufo' }))).status).toBe(422)
  expect((await buddy.POST(req({ buddy: 'x' }))).status).toBe(400)
  expect((await progress.PUT(req({ rev: 0, data: { x: 'a'.repeat(270_000) } }))).status).toBe(413)
  expect((await points.POST(req({ project: '没有' }))).status).toBe(400)
})

test('注册后并入游客进度；覆盖要先解锁家长区', async () => {
  const legacy = { points: 640, pet: 2, settings: { voice: false }, days: {}, games: { sudoku: { levels: { a: { stars: 1 } } } } }
  expect(await (await merge.POST(req({ legacy }))).json()).toEqual({ merged: true, points: 640 })
  expect(await bootJs()).toMatchObject({ kid: { points: 640, buddy: 'cat' }, progress: { game: { levels: { a: { stars: 1 } } }, settings: { voice: false } } })
  const other = { ...legacy, points: 700, games: { sudoku: { levels: { b: {} } } } }
  expect((await (await merge.POST(req({ legacy: other }))).json()).merged).toBe(false)
  A.lockParent(cookie!)
  expect((await merge.POST(req({ legacy: other, replace: true }))).status).toBe(403)
  await A.unlockParent(cookie!, 'password', 'x')
  expect(await (await merge.POST(req({ legacy: other, replace: true }))).json()).toEqual({ merged: true, points: 700 })
})

test('下载数据要先解锁家长区', async () => {
  const { GET } = await import('@/app/parent/export/route')
  const r = await GET()
  expect([r.status, (await r.json()).account.login]).toEqual([200, `u${n}@b.cc`])
  A.lockParent(cookie!); expect((await GET()).status).toBe(403)
  cookie = undefined; expect((await GET()).status).toBe(403)
})
