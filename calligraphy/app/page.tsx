import Link from 'next/link'
import { setup } from './actions'
import { Stars, Top } from '@/components/Bits'
import { ChildForm } from '@/components/ChildForm'
import { Start } from '@/components/Start'
import { requireKid } from '@/lib/auth'
import { LITERACY } from '@/lib/chars'
import { isCharItem } from '@/lib/compose'
import { DIM } from '@/lib/dims'
import { dimProfile, weakest } from '@/lib/profile'
import { assignments, child, evaluations, focusOf, history, items, stars, suggestLiteracy } from '@/lib/repo'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const { kid } = await requireKid(), c = child(kid.id)
  if (!c) return <>
    <Top />
    <h1>{kid.nickname}，第一次来写字</h1>
    <section className="panel"><ChildForm action={setup} literacy={LITERACY} grade={kid.grade} submit="开始写字" /></section>
  </>
  const list = assignments(c.id), open = list.find(a => a.status === 'todo'), done = list.filter(a => a.status === 'done')
  const h = history(c.id), weak = weakest(dimProfile(h)), more = suggestLiteracy(c, h)
  return <>
    <Top><Link href="/progress">我的进步</Link><Link href="/settings">家长设置</Link></Top>
    <h1>{c.nickname}，来写字吧</h1>
    <section className="panel today">
      <div>
        <h2>{open ? `第 ${open.seq} 次练字，还没写完` : done.length ? '今天的练习' : '第一次练字'}</h2>
        <p>{open && focusOf(open).length ? `重点练：${focusOf(open).map(d => DIM[d].name).join('、')}`
          : !done.length ? '先写几个字，看看你现在写得怎么样。认真写就好。'
          : weak.length ? `会重点练：${weak.map(d => DIM[d.dim].name).join('、')}` : '上次写得很好，这次认识一些新朋友。'}</p>
        {open && <p className="line-chars">{items(open.id).filter(isCharItem).map(i => i.char).join(' ')}</p>}
      </div>
      <Start open={!!open} label={open ? '接着写' : '开始写'} />
    </section>
    {more && <p className="tipbar">最近三次都写得很好。家长可以在<Link href="/settings">设置</Link>里把会写字数从 {c.literacy} 加到 {more}。</p>}
    {done.length > 0 && <section><h2>写过的作业</h2><ul className="past">{done.slice(0, 6).map(a => <li key={a.id}><Link href={`/a/${a.id}/result`}>
      <span>第 {a.seq} 次</span><em>{items(a.id).filter(isCharItem).map(i => i.char).join('')}</em><Stars n={stars(evaluations(a.analysis_id!))} /></Link></li>)}</ul></section>}
  </>
}
