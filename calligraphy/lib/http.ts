import { NextResponse } from 'next/server'
import { getSession } from './auth'
import { type Assignment, myAssignment } from './repo'

/** 只接受本站页面发来的修改请求，别的网站不能借浏览器往这里提交 */
export function sameSite(req: Request) {
  const origin = req.headers.get('origin')
  // 经门户转发时，浏览器看到的地址在 x-forwarded-host 里
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (origin && URL.canParse(origin) && new URL(origin).host === host) return null
  return NextResponse.json({ error: '请求来源不正确' }, { status: 403 })
}
/** 接口用：确认登录和归属，取到作业；不行就返回可以直接回给浏览器的错误 */
export async function apiAssignment(ctx: { params: Promise<{ id: string }> }): Promise<{ a: Assignment; bad?: undefined } | { a?: undefined; bad: Response }> {
  const s = await getSession()
  if (!s) return { bad: fail(new Error('登录已经失效，请重新登录'), 401) }
  const a = myAssignment(s.account.id, Number((await ctx.params).id))
  return a ? { a } : { bad: fail(new Error('没有找到这份作业'), 404) }
}
export const fail = (e: unknown, status = 400) =>
  NextResponse.json({ error: e instanceof Error ? e.message : '出错了' }, { status })
