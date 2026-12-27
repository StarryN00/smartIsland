import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Stars, Top } from '@/components/Bits'
import { Start } from '@/components/Start'
import { isCharItem } from '@/lib/compose'
import { DIM } from '@/lib/dims'
import { dimProfile, weakest } from '@/lib/profile'
import { assignments, child, evaluations, focusOf, history, items, stars, suggestLiteracy } from '@/lib/repo'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const c = child(Number((await params).id))
  if (!c) notFound()
  const list = assignments(c.id), open = list.find(a => a.status === 'todo'), done = list.filter(a => a.status === 'done')
  const h = history(c.id), weak = weakest(dimProfile(h)), more = suggestLiteracy(c, h)
  return <>
    <Top back="/" label="换人"><Link href={`/c/${c.id}/progress`}>我的进步</Link><Link href={`/c/${c.id}/settings`}>家长设置</Link></Top>
    <h1>{c.nickname}，来写字吧</h1>
    <section className="panel today">
      <div>
        <h2>{open ? `第 ${open.seq} 次练字，还没写完` : done.length ? '今天的练习' : '第一次练字'}</h2>
        <p>{open && focusOf(open).length ? `重点练：${focusOf(open).map(d => DIM[d].name).join('、')}`
          : !done.length ? '先写几个字，看看你现在写得怎么样。认真写就好。'
          : weak.length ? `会重点练：${weak.map(d => DIM[d.dim].name).join('、')}` : '上次写得很好，这次认识一些新朋友。'}</p>
        {open && <p className="line-chars">{items(open.id).filter(isCharItem).map(i => i.char).join(' ')}</p>}
      </div>
      <Start childId={c.id} open={!!open} label={open ? '接着写' : '开始写'} />
    </section>
    {more && <p className="tipbar">最近三次都写得很好。家长可以在<Link href={`/c/${c.id}/settings`}>设置</Link>里把会写字数从 {c.literacy} 加到 {more}。</p>}
    {done.length > 0 && <section><h2>写过的作业</h2><ul className="past">{done.slice(0, 6).map(a => <li key={a.id}><Link href={`/a/${a.id}/result`}>
      <span>第 {a.seq} 次</span><em>{items(a.id).filter(isCharItem).map(i => i.char).join('')}</em><Stars n={stars(evaluations(a.analysis_id!))} /></Link></li>)}</ul></section>}
  </>
}
