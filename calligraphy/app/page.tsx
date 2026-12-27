import Link from 'next/link'
import { addChild } from './actions'
import { ChildForm } from '@/components/ChildForm'
import { GRADES, LITERACY } from '@/lib/chars'
import { assignments, children } from '@/lib/repo'

export const dynamic = 'force-dynamic'

export default function Home() {
  const kids = children()
  return <>
    <h1>{kids.length ? '今天谁来写字？' : '先认识一下'}</h1>
    {kids.length > 0 && <ul className="kids">{kids.map(k => <li key={k.id}><Link href={`/c/${k.id}`}>
      <b>{k.nickname}</b><span>{GRADES[k.grade - 1].name}，写过 {assignments(k.id).filter(a => a.status === 'done').length} 次</span></Link></li>)}</ul>}
    {kids.length ? <details className="panel"><summary>再加一个孩子</summary><ChildForm action={addChild} literacy={LITERACY} submit="建好了，开始" /></details>
      : <section className="panel"><ChildForm action={addChild} literacy={LITERACY} submit="建好了，开始" /></section>}
  </>
}
