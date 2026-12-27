import { NextResponse } from 'next/server'

/** 只接受本站页面发来的修改请求，别的网站不能借浏览器往这里提交 */
export function sameSite(req: Request) {
  const origin = req.headers.get('origin')
  // 经门户转发时，浏览器看到的地址在 x-forwarded-host 里
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (origin && URL.canParse(origin) && new URL(origin).host === host) return null
  return NextResponse.json({ error: '请求来源不正确' }, { status: 403 })
}
export const fail = (e: unknown, status = 400) =>
  NextResponse.json({ error: e instanceof Error ? e.message : '出错了' }, { status })
