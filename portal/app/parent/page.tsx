import { kids, MAX_KIDS } from '@island/platform/auth'
import Link from 'next/link'
import { lock, logout } from '@/app/account-actions'
import { Back } from '@/components/Art'
import { Avatar } from '@/components/Avatar'
import { KidForm, PasswordForm } from '@/components/Forms'
import { ReplaceProgress } from '@/components/GuestMerge'
import { Report } from '@/components/Report'
import { requireParent } from '@/lib/auth'

export default async function Parent() {
  const s = await requireParent(), list = kids(s.account.id)
  return <main className="parent">
    <header className="bar"><Link className="round" href="/" aria-label="回首页"><Back /></Link><h1 className="logo">家长中心</h1>
      <form action={lock}><button className="chip">锁上，交给孩子</button></form></header>
    <section className="sheet"><h2>孩子</h2>
      {list.map(k => <details key={k.id}><summary><Avatar id={k.avatar} /><b>{k.nickname}</b><small>{k.grade ? `${k.grade} 年级` : '还没填年级'} · {k.points} 颗星</small></summary><Report kid={k.id} /><KidForm key={`${k.nickname}|${k.avatar}|${k.grade}`} kid={{ id: k.id, nickname: k.nickname, avatar: k.avatar, grade: k.grade }} />{s.kid?.id === k.id && <ReplaceProgress kid={k.id} name={k.nickname} points={k.points} />}</details>)}
      {list.length < MAX_KIDS ? <details key={`new-${list.length}`}><summary><b>添加孩子</b></summary><KidForm /></details> : <p>最多添加 {MAX_KIDS} 个孩子。</p>}
    </section>
    <section className="sheet"><h2>账号</h2><p>{s.account.login}</p>
      <details><summary><b>改密码</b></summary><PasswordForm /></details>
      <form action={logout}><button className="btn plain">退出登录</button></form></section>
  </main>
}
