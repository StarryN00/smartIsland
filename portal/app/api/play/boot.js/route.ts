import { project, subjectOf } from '@island/platform/registry'
import { getSession } from '@/lib/auth'
import { guestTrial, trialOver } from '@/lib/guest'

/** 静态项目（如数独）启动时用 <script> 同步加载，告诉它现在是谁在玩。返回的是脚本，不是 JSON */
export async function GET(req: Request) {
  const p = project(new URL(req.url).searchParams.get('project'))
  if (!p) return new Response('没有这个项目', { status: 404 })
  const s = await getSession(), t = s ? null : await guestTrial()
  // 去别的页面时，后面的脚本还会继续执行，先给一份空的启动信息，避免它按单机版跑起来
  const leave = (to: string) => `window.__ISLAND_BOOT__={leaving:true};location.replace(${JSON.stringify(to)});`
  const boot = (who: object) => `window.__ISLAND_BOOT__=${JSON.stringify({
    ...who, project: p.id, subject: subjectOf(p).name, home: '/', me: '/me', register: '/register',
  }).replaceAll('<', '\\u003c')};`
  // 登录后的存档和积分同步在阶段 3 做，目前仍存在这台设备上
  const js = s ? (s.kid ? boot({ mode: 'kid', kid: { nickname: s.kid.nickname }, trial: null }) : leave('/who'))
    : p.guest === 'none' || !t ? leave('/welcome') : t.expired ? leave(trialOver)
    : boot({ mode: 'guest', trial: { endsAt: t.endsAt, daysLeft: t.daysLeft } })
  return new Response(js, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } })
}
