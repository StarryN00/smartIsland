// 孩子被彻底删除后，书法的记录和照片一起消失；导出只给解锁了的家长
import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, expect, test, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'cleanup-'))
Object.assign(process.env, { STORAGE_DIR: dir, REGISTRATION: 'open' })
let cookie: string | undefined
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => cookie ? { value: cookie } : undefined }), headers: async () => new Headers() }))
const A = await import('@island/platform/auth'), M = await import('@island/platform/maintain')
const repo = await import('@/lib/repo'), { db, one, photoDir } = await import('@/lib/db'), { savePhoto } = await import('@/lib/files'), { sweepPhotos } = await import('@/lib/cleanup')
const { GET } = await import('@/app/api/export/route')
afterAll(() => { db().close(); rmSync(dir, { recursive: true, force: true }) })

const work = async (kid: number) => {
  repo.saveProfile(kid, { grade: 2 })
  const a = repo.assignment(repo.currentAssignment(kid))!
  await savePhoto(a, await sharp({ create: { width: 900, height: 900, channels: 3, background: '#eee' } }).jpeg().toBuffer())
  repo.parentReview(a.id, [{ item_id: null, dim: 'neat', score: 4 }], '', '妈妈')
  return { a: a.id, file: repo.photos(a.id)[0].file }
}

test('清理只删过期孩子的照片，别人的和不认识的文件不动', async () => {
  const token = await A.register({ login: 'a@b.cc', password: 'password', consent: true }, '1'), { account, kid } = A.sessionOf(token)!
  const gone = A.addKid(account.id, { nickname: '小雨' }), mine = await work(kid!.id), theirs = await work(gone)
  writeFileSync(join(photoDir(), '手工放的.jpg'), '')
  const old = new Date(Date.now() - 40 * 86_400_000)
  for (const f of readdirSync(photoDir())) utimesSync(join(photoDir(), f), old, old)
  A.deleteKid(account.id, gone); M.purge()
  expect(sweepPhotos()).toBe(0) // 还能恢复，照片要留着
  db().prepare('UPDATE kids SET deleted_at = ? WHERE id = ?').run(old.toISOString(), gone)
  expect(M.purge().kids).toBe(1)
  writeFileSync(join(photoDir(), `9-${crypto.randomUUID()}.jpg`), '') // 刚写下、还没登记的
  expect(sweepPhotos()).toBe(1)
  expect([existsSync(join(photoDir(), theirs.file)), existsSync(join(photoDir(), mine.file)), readdirSync(photoDir()).length]).toEqual([false, true, 3])
  expect([one('SELECT 1 FROM assignments WHERE id = ?', theirs.a), one('SELECT 1 FROM calligraphy_profiles WHERE kid_id = ?', gone)]).toEqual([undefined, undefined])
  expect(db().prepare('PRAGMA foreign_key_check').all()).toEqual([])

  cookie = token
  const text = await (await GET()).text()
  expect(JSON.parse(text)).toMatchObject({ kids: [{ nickname: A.DEFAULT_NICKNAME, profile: { grade: 2 }, assignments: [{ id: mine.a, photos: [mine.file], result: { source: 'parent', scores: [{ dim: 'neat', score: 4 }] } }] }] })
  A.lockParent(token); expect((await GET()).status).toBe(403)
  cookie = undefined; expect((await GET()).status).toBe(403)
})
