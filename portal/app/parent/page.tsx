import { deletedKids, KEEP_DAYS, kids, MAX_KIDS } from '@island/platform/auth'
import Link from 'next/link'
import { lock, logout } from '@/app/account-actions'
import { Back } from '@/components/Art'
import { Avatar } from '@/components/Avatar'
import { DeleteAccountForm, DeleteKid, KidForm, PasswordForm, RestoreKid } from '@/components/Forms'
import { ReplaceProgress } from '@/components/GuestMerge'
import { Report } from '@/components/Report'
import { requireParent } from '@/lib/auth'

export default async function Parent() {
  const s = await requireParent(), list = kids(s.account.id)
  return <main className="parent">
    <header className="bar"><Link className="round" href="/" aria-label="回首页"><Back /></Link><h1 className="logo">家长中心</h1>
      <form action={lock}><button className="chip">锁上，交给孩子</button></form></header>
    <section className="sheet"><h2>孩子</h2>
      {list.map(k => <details key={k.id}><summary><Avatar id={k.avatar} /><b>{k.nickname}</b><small>{k.grade ? `${k.grade} 年级` : '还没填年级'} · {k.points} 颗星</small></summary><Report kid={k.id} /><KidForm key={`${k.nickname}|${k.avatar}|${k.grade}`} kid={{ id: k.id, nickname: k.nickname, avatar: k.avatar, grade: k.grade }} />{s.kid?.id === k.id && <ReplaceProgress kid={k.id} name={k.nickname} points={k.points} />}{list.length > 1 && <DeleteKid id={k.id} name={k.nickname} days={KEEP_DAYS} />}</details>)}
      {list.length < MAX_KIDS ? <details key={`new-${list.length}`}><summary><b>添加孩子</b></summary><KidForm /></details> : <p>最多添加 {MAX_KIDS} 个孩子。</p>}
      {deletedKids(s.account.id).map(k => <RestoreKid key={k.id} id={k.id} name={k.nickname} left={k.daysLeft} />)}
    </section>
    <section className="sheet"><h2>数据</h2>
      <p>下载的是 JSON 文件，可以留底，也可以交给别的程序用。书法照片不在里面，请到每次作业的页面查看。</p>
      <div className="act row"><a className="btn small plain" href="/parent/export" download>下载账户和数独数据</a><a className="btn small plain" href="/play/calligraphy/api/export" download>下载书法记录</a></div>
      <Link className="quiet" href="/privacy">隐私说明</Link>
    </section>
    <section className="sheet"><h2>账号</h2><p>{s.account.login}</p>
      <details><summary><b>改密码</b></summary><PasswordForm /></details>
      <details><summary><b>删除账户</b></summary><DeleteAccountForm days={KEEP_DAYS} /></details>
      <form action={logout}><button className="btn plain">退出登录</button></form></section>
  </main>
}
