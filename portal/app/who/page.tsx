import { kids, MAX_KIDS } from '@island/platform/auth'
import Link from 'next/link'
import { choose } from '@/app/account-actions'
import { Avatar } from '@/components/Avatar'
import { requireAccount } from '@/lib/auth'

export default async function Who() {
  const s = await requireAccount(), list = kids(s.account.id)
  return <main className="who">
    <h1>今天谁来玩？</h1>
    <div className="faces">{list.map(k => <form key={k.id} action={choose.bind(null, k.id)}>
      <button className="face" aria-pressed={s.kid?.id === k.id}><Avatar id={k.avatar} /><b>{k.nickname}</b></button></form>)}</div>
    <p className="links">{list.length < MAX_KIDS && <Link className="quiet" href="/parent">添加孩子</Link>}<Link className="quiet" href="/parent">家长中心</Link></p>
  </main>
}
