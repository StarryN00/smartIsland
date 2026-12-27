import { project, subjectOf } from '@island/platform/registry'
import { guestTrial, trialOver } from '@/lib/guest'

/** 静态项目（如数独）启动时用 <script> 同步加载，告诉它现在是谁在玩。返回的是脚本，不是 JSON */
export async function GET(req: Request) {
  const p = project(new URL(req.url).searchParams.get('project'))
  if (!p) return new Response('没有这个项目', { status: 404 })
  const t = await guestTrial()
  // 去别的页面时，后面的脚本还会继续执行，先给一份空的启动信息，避免它按单机版跑起来
  const leave = (to: string) => `window.__ISLAND_BOOT__={leaving:true};location.replace(${JSON.stringify(to)});`
  const js = p.guest === 'none' || !t ? leave('/welcome') : t.expired ? leave(trialOver)
    : `window.__ISLAND_BOOT__=${JSON.stringify({
      mode: 'guest', project: p.id, subject: subjectOf(p).name, home: '/', me: '/me', register: '/register',
      trial: { endsAt: t.endsAt, daysLeft: t.daysLeft },
    }).replaceAll('<', '\\u003c')};`
  return new Response(js, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } })
}
