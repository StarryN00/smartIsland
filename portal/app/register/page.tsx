import { registration } from '@island/platform/auth'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { RegisterForm } from '@/components/Forms'
import { getSession } from '@/lib/auth'

export const dynamic = 'force-dynamic' // 能不能注册由环境变量决定，不能在构建时写死

export default async function Page() {
  if (await getSession()) redirect('/')
  const mode = registration()
  return <main className="door"><section className="phone">
    <h1>注册</h1>
    {mode === 'closed' ? <p>现在不开放注册。</p> : <><p>由家长来填。这台设备上的进度会保留。</p><RegisterForm invite={mode === 'invite'} /></>}
    <Link className="quiet" href="/login">已经有账号，去登录</Link>
  </section></main>
}
