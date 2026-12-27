// 账户、会话、孩子档案。这里不依赖任何框架：Cookie 的读写和页面跳转由各应用自己的 lib/auth.ts 做
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { all, one, run, storageDir, tx } from './db.ts'

export const SESSION_COOKIE = 'island_sid'
/** Cookie 留久一点，真正的有效期由数据库里的会话决定 */
export const SESSION_COOKIE_AGE = 400 * 86_400
export const DEFAULT_NICKNAME = '小探险家'
export const AVATARS = ['sun', 'moon', 'cloud', 'tree', 'fish', 'boat'] as const
export const MAX_KIDS = 5
/** 删除后还能恢复的天数，过了就彻底清除 */
export const KEEP_DAYS = 30
/** 自动备份保留几天 */
export const BACKUP_DAYS = 7
const MINUTE = 60_000, DAY = 86_400_000, SESSION = 30 * DAY, PARENT = 15 * MINUTE

/** 可以直接给用户看的错误。其他错误只显示「出错了」，不泄露细节 */
export class UserError extends Error {}
export const messageOf = (e: unknown) => {
  if (e instanceof UserError) return e.message
  console.error(e)
  return '出错了，请再试一次'
}

export interface Kid { id: number; account_id: number; nickname: string; avatar: string; grade: number | null; points: number; buddy: string }
export interface Session { account: { id: number; login: string }; kid: Kid | null; parent: boolean }

const iso = (t = Date.now()) => new Date(t).toISOString()
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)))

// ---------- 密码 ----------
const N = 16384, R = 8, P = 1
const derive = (pw: string, salt: Buffer, len: number, n = N, r = R, p = P) => new Promise<Buffer>((ok, no) =>
  scrypt(pw.normalize('NFKC'), salt, len, { N: n, r, p }, (e, k) => e ? no(e) : ok(k)))
export async function hashPassword(pw: string) {
  const salt = randomBytes(16)
  return ['scrypt', N, R, P, salt.toString('base64'), (await derive(pw, salt, 64)).toString('base64')].join('$')
}
async function verify(pw: string, stored: string) {
  const [, n, r, p, salt, hash] = stored.split('$'), want = Buffer.from(hash, 'base64')
  return timingSafeEqual(await derive(pw, Buffer.from(salt, 'base64'), want.length, +n, +r, +p), want)
}
function goodPassword(pw: string) {
  if (pw.length < 8) throw new UserError('密码至少要 8 个字符')
  if (pw.length > 72) throw new UserError('密码最多 72 个字符')
  return pw
}

export function parseLogin(input: string): { login: string; type: 'email' | 'phone' } {
  const s = input.trim().toLowerCase()
  if (s.length <= 100 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return { login: s, type: 'email' }
  const n = s.replace(/[\s-]/g, '')
  if (/^\+?\d{6,15}$/.test(n)) return { login: n, type: 'phone' }
  throw new UserError('账号要填邮箱或手机号')
}

// ---------- 限流 ----------
const REGISTER = '*register' // 不是合法账号，不会和真的账号撞上
/** 先记一次再验证，这样同时发来很多请求也绕不过次数限制。成功后调用返回的函数销掉这个账号的记录 */
function attempt(login: string, ip: string): () => void {
  tx(() => {
    run('DELETE FROM login_attempts WHERE at < ?', iso(Date.now() - DAY))
    const since = iso(Date.now() - 15 * MINUTE)
    const n = (col: 'login' | 'ip', v: string) => one<{ n: number }>(`SELECT COUNT(*) n FROM login_attempts WHERE ${col} = ? AND login <> ? AND at > ?`, v, REGISTER, since)!.n
    if (n('login', login) >= 10 || n('ip', ip) >= 10) throw new UserError('输错太多次了，请过 15 分钟再试')
    run('INSERT INTO login_attempts (login, ip, at) VALUES (?,?,?)', login, ip, iso())
  })
  return () => { run('DELETE FROM login_attempts WHERE login = ?', login) }
}
function limitRegister(ip: string) {
  tx(() => {
    if (one<{ n: number }>('SELECT COUNT(*) n FROM login_attempts WHERE login = ? AND ip = ? AND at > ?', REGISTER, ip, iso(Date.now() - 60 * MINUTE))!.n >= 5)
      throw new UserError('注册得太频繁了，请过一小时再试')
    run('INSERT INTO login_attempts (login, ip, at) VALUES (?,?,?)', REGISTER, ip, iso())
  })
}

// ---------- 注册 ----------
export type Registration = 'open' | 'invite' | 'closed'
export function registration(): Registration {
  const m = process.env.REGISTRATION
  return m === 'open' || m === 'closed' ? m : 'invite'
}
/** 邀请码：优先用环境变量，没设就在数据目录里生成一个，用 npm run invite 查看 */
export function inviteCode(): string {
  if (process.env.INVITE_CODE?.trim()) return process.env.INVITE_CODE.trim()
  const file = join(storageDir(), 'invite-code'), abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // 去掉容易看错的字母和数字
  mkdirSync(storageDir(), { recursive: true })
  try { writeFileSync(file, Array.from({ length: 8 }, () => abc[randomInt(abc.length)]).join(''), { flag: 'wx', mode: 0o600 }) }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e }
  const code = readFileSync(file, 'utf8').trim()
  if (!code) throw new Error(`邀请码文件是空的，请删除后重试：${file}`)
  return code
}

/** 注册：建账户和一个默认的孩子，直接登录并选中。返回会话令牌 */
export async function register(f: { login: string; password: string; invite?: string; consent: boolean }, ip: string): Promise<string> {
  const mode = registration()
  if (mode === 'closed') throw new UserError('现在不开放注册')
  const { login, type } = parseLogin(f.login), pw = goodPassword(f.password)
  if (!f.consent) throw new UserError('请先勾选同意')
  limitRegister(ip)
  if (mode === 'invite' && !same((f.invite ?? '').trim().toUpperCase(), inviteCode().toUpperCase())) throw new UserError('邀请码不对')
  const hash = await hashPassword(pw)
  return tx(() => {
    if (one('SELECT id FROM accounts WHERE login = ?', login)) throw new UserError('这个账号已经注册过了，请直接登录')
    const id = run('INSERT INTO accounts (login, login_type, password_hash, consent_at, created_at) VALUES (?,?,?,?,?)', login, type, hash, iso(), iso())
    return open(id, insertKid(id, { nickname: DEFAULT_NICKNAME, avatar: AVATARS[0], grade: null }))
  })
}

// ---------- 登录和会话 ----------
interface Account { id: number; login: string; password_hash: string; disabled_at: string | null }
let dummy: Promise<string> | undefined

/** 刚输过密码，所以家长区直接解锁一段时间 */
function open(accountId: number, kidId: number | null): string {
  const token = randomBytes(32).toString('base64url')
  run('DELETE FROM sessions WHERE expires_at < ?', iso())
  run('INSERT INTO sessions (token_hash, account_id, kid_id, parent_until, created_at, last_seen, expires_at) VALUES (?,?,?,?,?,?,?)',
    sha(token), accountId, kidId, iso(Date.now() + PARENT), iso(), iso(), iso(Date.now() + SESSION))
  return token
}

export async function login(f: { login: string; password: string }, ip: string): Promise<string> {
  const { login: name } = parseLogin(f.login), done = attempt(name, ip)
  const a = one<Account>('SELECT * FROM accounts WHERE login = ?', name)
  // 账号不存在也照样算一遍哈希，免得从快慢看出账号是否存在
  const ok = await verify(f.password.slice(0, 200), a?.password_hash ?? await (dummy ??= hashPassword('-')))
  if (!a || !ok || a.disabled_at) throw new UserError('账号或密码不对')
  done()
  const list = kids(a.id)
  return open(a.id, list.length === 1 ? list[0].id : null)
}

export function sessionOf(token: string | undefined): Session | null {
  if (!token) return null
  const h = sha(token), now = Date.now()
  const s = one<{ account_id: number; login: string; kid_id: number | null; parent_until: string | null; last_seen: string }>(`
    SELECT s.*, a.login FROM sessions s JOIN accounts a ON a.id = s.account_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND a.disabled_at IS NULL AND a.deleted_at IS NULL`, h, iso(now))
  if (!s) return null
  // 滑动续期，一天最多写一次
  if (s.last_seen < iso(now - DAY)) run('UPDATE sessions SET last_seen = ?, expires_at = ? WHERE token_hash = ?', iso(now), iso(now + SESSION), h)
  return {
    account: { id: s.account_id, login: s.login }, kid: s.kid_id === null ? null : kidOf(s.account_id, s.kid_id) ?? null,
    parent: !!s.parent_until && s.parent_until > iso(now),
  }
}
export const logout = (token: string) => { run('DELETE FROM sessions WHERE token_hash = ?', sha(token)) }

async function checkPassword(token: string, pw: string, ip: string): Promise<Session> {
  const s = sessionOf(token)
  if (!s) throw new UserError('登录已经失效，请重新登录')
  const done = attempt(s.account.login, ip)
  if (!await verify(pw.slice(0, 200), one<Account>('SELECT * FROM accounts WHERE id = ?', s.account.id)!.password_hash)) throw new UserError('密码不对')
  done()
  return s
}
/** 家长解锁：再输一次密码，15 分钟内有效 */
export async function unlockParent(token: string, pw: string, ip: string) {
  await checkPassword(token, pw, ip)
  run('UPDATE sessions SET parent_until = ? WHERE token_hash = ?', iso(Date.now() + PARENT), sha(token))
}
/** 立即锁上家长区，把设备交给孩子时用 */
export const lockParent = (token: string) => { run('UPDATE sessions SET parent_until = NULL WHERE token_hash = ?', sha(token)) }

/** 改密码，并让其他设备全部退出 */
export async function changePassword(token: string, old: string, next: string, ip: string) {
  goodPassword(next)
  const s = await checkPassword(token, old, ip), hash = await hashPassword(next)
  tx(() => {
    run('UPDATE accounts SET password_hash = ? WHERE id = ?', hash, s.account.id)
    run('DELETE FROM sessions WHERE account_id = ? AND token_hash <> ?', s.account.id, sha(token))
  })
}
/** 管理员用：换成临时密码，并让所有设备退出 */
export async function resetPassword(input: string): Promise<string> {
  const { login: name } = parseLogin(input), temp = randomBytes(9).toString('base64url'), hash = await hashPassword(temp)
  tx(() => {
    const a = one<{ id: number }>('SELECT id FROM accounts WHERE login = ?', name)
    if (!a) throw new UserError('没有这个账号')
    run('UPDATE accounts SET password_hash = ? WHERE id = ?', hash, a.id)
    run('DELETE FROM sessions WHERE account_id = ?', a.id)
    run('DELETE FROM login_attempts WHERE login = ?', name)
  })
  return temp
}

// ---------- 孩子 ----------
const KID = 'id, account_id, nickname, avatar, grade, points, buddy'
export const kids = (accountId: number) => all<Kid>(`SELECT ${KID} FROM kids WHERE account_id = ? AND deleted_at IS NULL ORDER BY id`, accountId)
export const kidOf = (accountId: number, id: number) => one<Kid>(`SELECT ${KID} FROM kids WHERE id = ? AND account_id = ? AND deleted_at IS NULL`, id, accountId)

function cleanKid(f: Record<string, unknown>) {
  const nickname = String(f.nickname ?? '').trim(), grade = Number(f.grade)
  if (!nickname) throw new UserError('请填写昵称')
  if ([...nickname].length > 8) throw new UserError('昵称最多 8 个字')
  return {
    nickname, avatar: AVATARS.find(a => a === f.avatar) ?? AVATARS[0],
    grade: Number.isInteger(grade) && grade >= 1 && grade <= 6 ? grade : null,
  }
}
/** 要在事务里调用。迁移旧数据时也用它 */
export const insertKid = (accountId: number, k: { nickname: string; avatar: string; grade: number | null }) =>
  run('INSERT INTO kids (account_id, nickname, avatar, grade, created_at) VALUES (?,?,?,?,?)', accountId, k.nickname, k.avatar, k.grade, iso())

export function addKid(accountId: number, f: Record<string, unknown>): number {
  const k = cleanKid(f)
  return tx(() => {
    if (kids(accountId).length >= MAX_KIDS) throw new UserError(`最多添加 ${MAX_KIDS} 个孩子`)
    return insertKid(accountId, k)
  })
}
export function updateKid(accountId: number, id: number, f: Record<string, unknown>) {
  const k = cleanKid(f)
  if (!kidOf(accountId, id)) throw new UserError('没有找到这个孩子')
  run('UPDATE kids SET nickname = ?, avatar = ?, grade = ? WHERE id = ? AND account_id = ?', k.nickname, k.avatar, k.grade, id, accountId)
}
export function selectKid(token: string, id: number) {
  const s = sessionOf(token)
  if (!s || !kidOf(s.account.id, id)) throw new UserError('没有找到这个孩子')
  run('UPDATE sessions SET kid_id = ? WHERE token_hash = ?', id, sha(token))
}

// ---------- 删除 ----------
/** 先标记，30 天后由 maintain.ts 彻底清除。选中这个孩子的设备会回到「谁来玩」 */
export function deleteKid(accountId: number, id: number) {
  tx(() => {
    if (!kidOf(accountId, id)) throw new UserError('没有找到这个孩子')
    if (kids(accountId).length < 2) throw new UserError('至少要留一个孩子。以后都不用了的话，可以删除整个账户')
    run('UPDATE kids SET deleted_at = ? WHERE id = ?', iso(), id)
    run('UPDATE sessions SET kid_id = NULL WHERE kid_id = ?', id)
  })
}
export interface DeletedKid extends Kid { daysLeft: number }
export const deletedKids = (accountId: number): DeletedKid[] =>
  all<Kid & { deleted_at: string }>(`SELECT ${KID}, deleted_at FROM kids WHERE account_id = ? AND deleted_at > ? ORDER BY deleted_at DESC`, accountId, iso(Date.now() - KEEP_DAYS * DAY))
    .map(({ deleted_at, ...k }) => ({ ...k, daysLeft: Math.ceil((Date.parse(deleted_at) + KEEP_DAYS * DAY - Date.now()) / DAY) }))
export function restoreKid(accountId: number, id: number) {
  tx(() => {
    if (!deletedKids(accountId).some(k => k.id === id)) throw new UserError('没有找到这个孩子')
    if (kids(accountId).length >= MAX_KIDS) throw new UserError(`最多 ${MAX_KIDS} 个孩子，放不下了`)
    run('UPDATE kids SET deleted_at = NULL WHERE id = ?', id)
  })
}
/** 删除中的账户改成这个登录名。带空格，不可能和真的账号撞上；原来的账号空出来，可以重新注册 */
const parked = (id: number, login: string) => `deleted ${id} ${login}`
/** 删除账户：要再输一次密码，所有设备立即退出 */
export async function deleteAccount(token: string, pw: string, ip: string) {
  const { account } = await checkPassword(token, pw, ip)
  tx(() => {
    run('UPDATE accounts SET deleted_at = ?, login = ? WHERE id = ? AND deleted_at IS NULL', iso(), parked(account.id, account.login), account.id)
    run('DELETE FROM sessions WHERE account_id = ?', account.id)
  })
}
/** 管理员用：30 天内恢复删除的账户 */
export function restoreAccount(input: string) {
  const { login: name } = parseLogin(input)
  tx(() => {
    const a = all<{ id: number; login: string }>('SELECT id, login FROM accounts WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC').find(x => x.login === parked(x.id, name))
    if (!a) throw new UserError('没有找到这个删除过的账号，可能已经彻底清除了')
    if (one('SELECT 1 FROM accounts WHERE login = ?', name)) throw new UserError('这个账号已经重新注册过了，不能恢复')
    run('UPDATE accounts SET deleted_at = NULL, login = ? WHERE id = ?', name, a.id)
  })
}

/** 反向代理会把真实地址加在最后；没有代理时就是连接方的地址 */
export const clientIp = (h: { get(k: string): string | null }) => h.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown'
