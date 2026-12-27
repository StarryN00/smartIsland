import { TRIAL_DAYS } from '@island/platform/guest'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BuddyPic } from '@/components/BuddyPic'
import { getSession } from '@/lib/auth'
import { guestTrial } from '@/lib/guest'
import { begin } from './actions'

export default async function Welcome() {
  if (await getSession()) redirect('/')
  const t = await guestTrial(), over = !!t?.expired
  return <main className="door"><section className="phone is-active">
    <BuddyPic id="owl" />
    <h1>{over ? '试玩结束啦' : '欢迎来到聪明岛'}</h1>
    <p>{over ? '注册后可以继续，之前的进度都还在。' : '边玩边学的小岛，没有广告。'}</p>
    {!over && <form action={begin}><button className="btn yellow">{t ? '继续玩' : '先玩玩看'}</button></form>}
    <Link className={over ? 'btn' : 'btn plain'} href="/register">注册</Link>
    <Link className="quiet" href="/login">已经有账号，去登录</Link>
    {!over && <p className="cap">{t ? `还能试玩 ${t.daysLeft} 天。` : `不用填任何信息，可以试玩 ${TRIAL_DAYS} 天。`}进度只存在这台设备上，注册后不会丢。</p>}
  </section></main>
}
