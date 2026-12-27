import type { Kid, Session } from '@island/platform/auth'
import { MAX_PROGRESS, PlayError } from '@island/platform/play'
import { project, type Project } from '@island/platform/registry'
import { getSession } from './auth'

const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** 只接受本站页面发来的修改请求 */
function sameSite(req: Request) {
  const origin = req.headers.get('origin'), host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  return !!origin && URL.canParse(origin) && new URL(origin).host === host
}
/**
 * 静态项目用的写接口。身份只从登录会话取；请求里的 kid 只用来核对：
 * 页面开着的时候，别的标签页可能已经换了孩子，这时不能把分数记到另一个孩子头上
 */
export const playRoute = (run: (kid: Kid, body: Record<string, unknown>, p: Project, s: Session) => object | Response) => async (req: Request) => {
  if (!sameSite(req)) return json({ error: '请求来源不正确' }, 403)
  const s = await getSession()
  if (!s) return json({ error: '登录已经失效' }, 401)
  const text = await req.text()
  if (text.length > MAX_PROGRESS + 4096) return json({ error: '内容太大了' }, 413)
  let body: unknown
  try { body = JSON.parse(text) } catch { /* 下面统一处理 */ }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: '格式不正确' }, 400)
  const b = body as Record<string, unknown>, p = project(typeof b.project === 'string' ? b.project : null)
  if (!s.kid || b.kid !== s.kid.id) return json({ error: '已经换了孩子', reason: 'kid' }, 409)
  if (!p) return json({ error: '没有这个项目' }, 400)
  try {
    const r = run(s.kid, b, p, s)
    return r instanceof Response ? r : json(r)
  } catch (e) {
    if (e instanceof PlayError) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: '出错了' }, 500)
  }
}
export { json }
