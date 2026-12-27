import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'island-'))
Object.assign(process.env, { STORAGE_DIR: dir, INVITE_CODE: 'Hello-1' })
const A = await import('../auth.ts')
const { all, db, one, run } = await import('../db.ts')
afterAll(() => { db().close(); rmSync(dir, { recursive: true, force: true }) })
beforeEach(() => run('DELETE FROM login_attempts'))
afterEach(() => { vi.useRealTimers(); delete process.env.REGISTRATION })

const pw = 'correct horse'
const join_ = (login: string, more = {}) => A.register({ login, password: pw, invite: 'hello-1', consent: true, ...more }, '1.1.1.1')

test('快捷注册：建好默认孩子并选中；密码和令牌都不以原文入库', async () => {
  const token = await join_(' Mum@Example.com ')
  expect(A.sessionOf(token)).toMatchObject({ account: { login: 'mum@example.com' }, kid: { nickname: '小探险家', grade: null }, parent: true })
  const dump = JSON.stringify([all('SELECT * FROM accounts'), all('SELECT * FROM sessions')])
  expect(dump).not.toContain(pw); expect(dump).not.toContain(token)
  await expect(join_('mum@example.com')).rejects.toThrow('已经注册过')
})

test('邀请码不对、没勾同意、密码太短、关闭注册，都不能注册', async () => {
  await expect(join_('a@b.cc', { invite: 'nope' })).rejects.toThrow('邀请码不对')
  await expect(join_('a@b.cc', { invite: undefined })).rejects.toThrow('邀请码不对')
  await expect(join_('a@b.cc', { consent: false })).rejects.toThrow('同意')
  await expect(join_('a@b.cc', { password: '1234567' })).rejects.toThrow('8 个')
  await expect(join_('不是账号')).rejects.toThrow('邮箱或手机号')
  process.env.REGISTRATION = 'closed'
  await expect(join_('a@b.cc')).rejects.toThrow('不开放')
  expect(one('SELECT id FROM accounts WHERE login = ?', 'a@b.cc')).toBeUndefined()
})

test('同一个 IP 一小时最多提交 5 次注册，猜邀请码也算', async () => {
  for (let i = 0; i < 5; i++) await expect(join_('g@b.cc', { invite: `x${i}` })).rejects.toThrow('邀请码')
  await expect(join_('g@b.cc')).rejects.toThrow('太频繁')
})

test('登录：错误提示不透露账号是否存在；连错 10 次后，正确密码也要等 15 分钟', async () => {
  await join_('13800000000')
  await expect(A.login({ login: 'nobody@b.cc', password: pw }, '2.2.2.2')).rejects.toThrow('账号或密码不对')
  // 同时发出，不能靠并发多试几次
  const all12 = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => A.login({ login: '138-0000-0000', password: 'wrong' }, `3.3.3.${i}`)))
  const why = all12.map(r => (r as PromiseRejectedResult).reason.message)
  expect(why.filter(m => m === '账号或密码不对').length).toBe(10)
  await expect(A.login({ login: '13800000000', password: pw }, '4.4.4.4')).rejects.toThrow('15 分钟')
  vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ['Date'] })
  expect(A.sessionOf(await A.login({ login: '13800000000', password: pw }, '4.4.4.4'))!.kid).not.toBeNull()
})

test('同一个 IP 换着账号试，也会被挡住', async () => {
  for (let i = 0; i < 10; i++) await expect(A.login({ login: `u${i}@b.cc`, password: 'x' }, '5.5.5.5')).rejects.toThrow('不对')
  await expect(A.login({ login: 'u99@b.cc', password: 'x' }, '5.5.5.5')).rejects.toThrow('15 分钟')
})

test('会话 30 天不用会过期，用着就续期；退出后立即失效', async () => {
  const t = await join_('s1@b.cc'), start = Date.now(), at = (d: number) => vi.useFakeTimers({ now: start + d * 86_400_000, toFake: ['Date'] })
  at(20); expect(A.sessionOf(t)).not.toBeNull()
  at(45); expect(A.sessionOf(t)).not.toBeNull()
  at(76); expect(A.sessionOf(t)).toBeNull()
  vi.useRealTimers()
  const u = await A.login({ login: 's1@b.cc', password: pw }, '1.1.1.1')
  A.logout(u)
  expect(A.sessionOf(u)).toBeNull(); expect(A.sessionOf('乱写的')).toBeNull(); expect(A.sessionOf(undefined)).toBeNull()
})

test('家长区 15 分钟后锁上，要再输密码', async () => {
  const t = await join_('p@b.cc')
  A.lockParent(t); expect(A.sessionOf(t)!.parent).toBe(false)
  await expect(A.unlockParent(t, 'wrong', '1')).rejects.toThrow('密码不对')
  await A.unlockParent(t, pw, '1'); expect(A.sessionOf(t)!.parent).toBe(true)
  vi.useFakeTimers({ now: Date.now() + 15 * 60_000 + 1, toFake: ['Date'] })
  expect(A.sessionOf(t)!.parent).toBe(false)
})

test('改密码后其他设备退出；重置密码后全部退出', async () => {
  const t = await join_('c@b.cc'), other = await A.login({ login: 'c@b.cc', password: pw }, '1')
  await expect(A.changePassword(t, 'wrong', 'new password', '1')).rejects.toThrow('密码不对')
  await A.changePassword(t, pw, 'new password', '1')
  expect(A.sessionOf(t)).not.toBeNull(); expect(A.sessionOf(other)).toBeNull()
  await expect(A.login({ login: 'c@b.cc', password: pw }, '1')).rejects.toThrow('不对')
  const temp = await A.resetPassword('c@b.cc')
  expect(A.sessionOf(t)).toBeNull()
  expect(A.sessionOf(await A.login({ login: 'c@b.cc', password: temp }, '1'))).not.toBeNull()
})

test('孩子：最多 5 个；碰不到别人家的孩子', async () => {
  const t = await join_('k1@b.cc'), s = A.sessionOf(t)!, t2 = await join_('k2@b.cc'), theirs = A.sessionOf(t2)!.kid!
  for (let i = 0; i < 4; i++) A.addKid(s.account.id, { nickname: `娃${i}`, grade: '2', avatar: 'fish' })
  expect(() => A.addKid(s.account.id, { nickname: '六' })).toThrow('最多')
  expect(() => A.addKid(s.account.id, { nickname: '一二三四五六七八九' })).toThrow('8 个字')
  expect(A.kids(s.account.id).map(k => k.id)).not.toContain(theirs.id)
  expect(A.kidOf(s.account.id, theirs.id)).toBeUndefined()
  expect(() => A.selectKid(t, theirs.id)).toThrow('没有找到')
  expect(() => A.updateKid(s.account.id, theirs.id, { nickname: '改你' })).toThrow('没有找到')
  A.selectKid(t, A.kids(s.account.id)[2].id)
  expect(A.sessionOf(t)!.kid).toMatchObject({ nickname: '娃1', grade: 2, avatar: 'fish' })
  // 有好几个孩子时，登录后要先选
  expect(A.sessionOf(await A.login({ login: 'k1@b.cc', password: pw }, '1'))!.kid).toBeNull()
})

test('没设邀请码时自动生成一个，并一直用下去', () => {
  delete process.env.INVITE_CODE
  const c = A.inviteCode()
  expect(c).toMatch(/^[A-Z2-9]{8}$/); expect(A.inviteCode()).toBe(c)
})

test('几个进程同时启动、同时写，不会报数据库被锁', async () => {
  const fresh = mkdtempSync(join(tmpdir(), 'island-')), lib = join(import.meta.dirname, '../db.ts')
  const code = `const { run, tx } = await import(${JSON.stringify(lib)}); for (let i = 0; i < 300; i++) tx(() => run("INSERT INTO login_attempts (login, ip, at) VALUES ('x','x','x')"))`
  const out = await Promise.all([1, 2, 3].map(() => new Promise<string>(ok => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, STORAGE_DIR: fresh } })
    let err = ''
    p.stderr.on('data', d => { err += d }); p.on('close', c => ok(c ? err : ''))
  })))
  expect(out).toEqual(['', '', ''])
  const { DatabaseSync } = await import('node:sqlite'), d = new DatabaseSync(join(fresh, 'data.db'))
  expect(d.prepare('SELECT COUNT(*) n FROM login_attempts').get()).toEqual({ n: 900 })
  d.close(); rmSync(fresh, { recursive: true })
})
