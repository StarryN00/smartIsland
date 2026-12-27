import { logout } from '@/app/account-actions'
import Link from 'next/link'
import { UnlockForm } from '@/components/Forms'
import { requireAccount } from '@/lib/auth'
import { safeNext } from '@/lib/next-url'

export default async function Unlock({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const s = await requireAccount()
  return <main className="door"><section className="phone">
    <h1>请家长来</h1>
    <p>再输一次密码，15 分钟内不用重复输。</p>
    <UnlockForm login={s.account.login} next={safeNext((await searchParams).next)} />
    <Link className="quiet" href="/">回首页</Link>
    <form action={logout}><button className="quiet link">退出登录</button></form>
  </section></main>
}
