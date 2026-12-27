// 越权检查：两家人各有一份作业，拿着自己的登录去开对方的网址
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'access-'))
Object.assign(process.env, { STORAGE_DIR: dir, REGISTRATION: 'open' })
let cookie: string | undefined
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (k: string) => k === 'island_sid' && cookie ? { value: cookie } : undefined }),
  headers: async () => new Headers({ host: 'island.test' }),
}))
const A = await import('@island/platform/auth')
const repo = await import('@/lib/repo'), { db } = await import('@/lib/db'), { savePhoto } = await import('@/lib/files')
const actions = await import('@/app/actions')
const img = await import('@/app/api/img/[name]/route'), photo = await import('@/app/api/photos/[id]/route')
const pdf = await import('@/app/api/assignments/[id]/pdf/route'), analyze = await import('@/app/api/assignments/[id]/analyze/route'), upload = await import('@/app/api/assignments/[id]/photos/route')
const pages = { task: (await import('@/app/a/[id]/page')).default, result: (await import('@/app/a/[id]/result/page')).default, review: (await import('@/app/a/[id]/review/page')).default }
const own = { home: (await import('@/app/page')).default, settings: (await import('@/app/settings/page')).default, progress: (await import('@/app/progress/page')).default }

interface Family { token: string; kid: number; a: number; photo: number; file: string }
const family = async (login: string): Promise<Family> => {
  const token = await A.register({ login, password: 'password', consent: true }, login), kid = A.sessionOf(token)!.kid!.id
  repo.saveProfile(kid, { grade: 1 })
  const a = repo.assignment(repo.currentAssignment(kid))!
  await savePhoto(a, await sharp({ create: { width: 900, height: 900, channels: 3, background: '#eee' } }).jpeg().toBuffer())
  const [p] = repo.photos(a.id)
  return { token, kid, a: a.id, photo: p.id, file: p.file }
}
let me: Family, them: Family
beforeAll(async () => { me = await family('me@b.cc'); them = await family('them@b.cc') })
afterAll(() => { db().close(); rmSync(dir, { recursive: true, force: true }) })
beforeEach(() => { cookie = me.token })

const p = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) })
const req = (method = 'GET', origin = 'http://island.test') => new Request('http://island.test/x', { method, headers: { origin, host: 'island.test' } })
/** 页面用抛错来表示 404 和跳转 */
const digest = (r: Promise<unknown>) => r.then(() => 'ok', e => String(e.digest ?? e))
const calls = (f: Family) => ({
  image: () => img.GET(req(), { params: Promise.resolve({ name: f.file }) }), pdf: () => pdf.GET(req(), p(f.a)), status: () => analyze.GET(req(), p(f.a)),
  analyze: () => analyze.POST(req('POST'), p(f.a)), upload: () => upload.POST(req('POST'), p(f.a)), remove: () => photo.DELETE(req('DELETE'), p(f.photo)),
})

test('自己家的能正常打开', async () => {
  for (const k of ['image', 'pdf', 'status'] as const) expect([k, (await calls(me)[k]()).status]).toEqual([k, 200])
  expect(await digest(pages.task(p(me.a)))).toBe('ok')
  expect(await digest(pages.review(p(me.a)))).toBe('ok')
  for (const [k, page] of Object.entries(own)) expect([k, await digest(page())]).toEqual([k, 'ok'])
})

test('别人家的作业、照片：接口和页面都是 404，数据没有变化', async () => {
  for (const [k, call] of Object.entries(calls(them))) expect([k, (await call()).status]).toEqual([k, 404])
  for (const [k, page] of Object.entries(pages)) expect([k, await digest(page(p(them.a)))]).toEqual([k, 'NEXT_HTTP_ERROR_FALLBACK;404'])
  expect(await digest(actions.swap(them.a))).toContain('404')
  expect(await digest(actions.review(them.a, {}, new FormData()))).toContain('404')
  expect(repo.photos(them.a).length).toBe(1)
  expect(repo.assignment(them.a)!.status).toBe('todo')
})

test('没登录：接口 401，页面去登录；在门户退出后立即失效', async () => {
  const t = await A.login({ login: 'me@b.cc', password: 'password' }, 'x')
  cookie = t
  expect((await calls(me).image()).status).toBe(200)
  A.logout(t)
  for (const [k, call] of Object.entries(calls(me))) expect([k, (await call()).status]).toEqual([k, 401])
  for (const page of [() => pages.task(p(me.a)), own.home, own.progress, own.settings]) expect(await digest(page())).toContain('http://island.test/login')
  expect(await digest(actions.begin({}, new FormData()))).toContain('/login')
})

test('家长改分和设置要先解锁', async () => {
  A.lockParent(me.token)
  expect(await digest(own.settings())).toContain('/parent/unlock?next=%2Fplay%2Fcalligraphy%2Fsettings')
  expect(await digest(pages.review(p(me.a)))).toContain('/parent/unlock')
  expect(await digest(actions.review(me.a, {}, new FormData()))).toContain('/parent/unlock')
  expect(await digest(actions.saveSettings({}, new FormData()))).toContain('/parent/unlock')
  expect(await digest(own.home())).toBe('ok')
})

test('快捷注册后，不填孩子信息就能进书法；没选孩子时先去选', async () => {
  cookie = await A.register({ login: 'new@b.cc', password: 'password', consent: true }, 'n')
  expect(await digest(own.home())).toBe('ok')
  expect(await digest(own.progress())).toContain(';/;')
  expect(await digest(actions.setup({}, new FormData()))).toContain(';/;')
  const kid = A.sessionOf(cookie)!.kid!
  expect(repo.child(kid.id)).toMatchObject({ nickname: '小探险家', grade: 1 })
  A.addKid(A.sessionOf(cookie)!.account.id, { nickname: '老二' })
  cookie = await A.login({ login: 'new@b.cc', password: 'password' }, 'n')
  expect(await digest(own.home())).toContain('http://island.test/who')
})

test('别的网站发来的修改请求会被拒绝', async () => {
  expect((await photo.DELETE(req('DELETE', 'http://evil.test'), p(me.photo))).status).toBe(403)
})
