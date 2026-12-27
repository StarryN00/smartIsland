import { clientIp, SESSION_COOKIE, SESSION_COOKIE_AGE, sessionOf, type Kid, type Session } from '@island/platform/auth'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { progressOf } from '@island/platform/play'
import { cache } from 'react'
import { requireTrial } from './guest'
import { accountSave } from './save'

/** 对外是 https 时，Cookie 只走加密连接 */
export const secureCookie = () => !!process.env.PUBLIC_ORIGIN?.startsWith('https:')
export const token = async () => (await cookies()).get(SESSION_COOKIE)?.value
export const ip = async () => clientIp(await headers())

export const getSession = cache(async () => sessionOf(await token()))
export async function requireAccount(): Promise<Session> {
  return await getSession() ?? redirect('/login')
}
/** 家长中心用：没解锁就先去输密码 */
export async function requireParent(): Promise<Session> {
  const s = await requireAccount()
  if (!s.parent) redirect('/parent/unlock')
  return s
}
export async function startSession(t: string) {
  (await cookies()).set(SESSION_COOKIE, t, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: SESSION_COOKIE_AGE, secure: secureCookie() })
}
export async function endSession() { (await cookies()).delete(SESSION_COOKIE) }

/** save 是登录后的存档；游客的在浏览器里，服务器不知道 */
export type Visitor = { kid: Kid; save: string; daysLeft: null } | { kid: null; save: null; daysLeft: number }
/** 首页和伙伴屋：登录了要先选孩子，没登录要在试玩期内 */
export async function requireVisitor(): Promise<Visitor> {
  const s = await getSession()
  if (!s) return { kid: null, save: null, daysLeft: (await requireTrial()).daysLeft }
  return s.kid ? { kid: s.kid, save: accountSave(s.kid, progressOf(s.kid.id, 'sudoku')?.data ?? null), daysLeft: null } : redirect('/who')
}
