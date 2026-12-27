// 登录在门户里做，这里只认同一个 Cookie。所有页面、操作、接口都用这几个函数确认身份和归属
import { type Kid, type Session, SESSION_COOKIE, sessionOf } from '@island/platform/auth'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { url } from './base'
import { type Assignment, child, type Child, myAssignment } from './repo'

export const getSession = async () => sessionOf((await cookies()).get(SESSION_COOKIE)?.value)

/** 去门户的页面。redirect 会自动加书法的前缀，所以要用完整地址 */
async function portal(path: string): Promise<never> {
  const h = await headers()
  redirect(`${process.env.PUBLIC_ORIGIN ?? `${h.get('x-forwarded-proto')?.split(',')[0] ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host')}`}${path}`)
}
export async function requireSession(): Promise<Session> { return await getSession() ?? portal('/login') }
export async function requireKid(): Promise<Session & { kid: Kid }> {
  const s = await requireSession()
  return s.kid ? { ...s, kid: s.kid } : portal('/who')
}
/** 当前孩子的书法档案，还没建就回书法首页去建 */
export async function requireChild(): Promise<Child> { return child((await requireKid()).kid.id) ?? redirect('/') }
/** 家长才能用的页面。back 是解锁后要回到的书法页面 */
export async function requireParent(back: string): Promise<Session> {
  const s = await requireSession()
  return s.parent ? s : portal(`/parent/unlock?next=${encodeURIComponent(url(back))}`)
}
/** 按网址里的 id 取作业。不是自己家的，和不存在一样 */
export async function requireAssignment(id: string | number): Promise<Assignment> {
  return myAssignment((await requireSession()).account.id, Number(id)) ?? notFound()
}
