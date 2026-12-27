import Link from 'next/link'
import { BuddyPic } from './BuddyPic'

export const NotReady = ({ title }: { title: string }) => <main className="door"><section className="phone">
  <BuddyPic id="dou" />
  <h1>{title}还在做</h1>
  <p>账户功能很快就来。现在的进度存在这台设备上，不会丢。</p>
  <Link className="btn plain" href="/">返回</Link>
</section></main>
