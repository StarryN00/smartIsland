import { url } from '@/lib/base'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Stars, Top } from '@/components/Bits'
import { Trend } from '@/components/Trend'
import { all } from '@/lib/db'
import { DIMS } from '@/lib/dims'
import { assignments, child, evaluations, history, items, stars } from '@/lib/repo'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const c = child(Number((await params).id))
  if (!c) notFound()
  const h = history(c.id), done = assignments(c.id).filter(a => a.status === 'done')
  const seqs = [...new Set(h.map(r => r.seq))].sort((a, b) => a - b)
  const trends = DIMS.map(d => ({
    d, points: seqs.flatMap(seq => {
      const s = h.filter(r => r.seq === seq && r.dim === d.id)
      return s.length ? [{ seq, score: s.reduce((t, r) => t + r.score, 0) / s.length }] : []
    }),
  })).filter(t => t.points.length)
  const shots = all<{ char: string; seq: number; file: string }>(`SELECT i.char, a.seq, k.file FROM crops k JOIN items i ON i.id = k.item_id JOIN assignments a ON a.id = k.assignment_id
    WHERE a.child_id = ? AND a.status = 'done' AND i.kind <> 'drill' ORDER BY a.seq`, c.id)
  const pairs = [...new Set(shots.map(s => s.char))].map(char => shots.filter(s => s.char === char)).filter(s => s.length > 1)
    .sort((a, b) => b[b.length - 1].seq - a[a.length - 1].seq)
  const groups = ['笔画', '结构', '占格', '整体'] as const
  return <>
    <Top back={`/c/${c.id}`} label="返回" />
    <h1>{c.nickname}的进步</h1>
    {!done.length ? <p className="lead">交过第一份作业后，这里会出现得分变化和同一个字的前后对比。</p> : <>
      <section><h2>各项得分</h2><p className="hint">每张小图是一项，从左到右是一次次作业，5 分最好。</p>
        {groups.map(g => { const t = trends.filter(x => x.d.group === g); return t.length > 0 && <div key={g}><h3>{g}</h3><div className="trends">{t.map(x => <Trend key={x.d.id} name={x.d.name} points={x.points} />)}</div></div> })}
        <details className="panel"><summary>用表格看</summary><div className="scroll"><table><thead><tr><th>项目</th>{seqs.map(s => <th key={s}>第 {s} 次</th>)}</tr></thead>
          <tbody>{trends.map(t => <tr key={t.d.id}><th>{t.d.name}</th>{seqs.map(s => <td key={s}>{t.points.find(p => p.seq === s)?.score.toFixed(1) ?? ''}</td>)}</tr>)}</tbody></table></div></details>
      </section>
      <section><h2>同一个字，前后比一比</h2>{pairs.length ? <ul className="pairs">{pairs.slice(0, 12).map(p => { const a = p[0], b = p[p.length - 1]; return <li key={a.char} className="panel"><h3>{a.char}</h3>
        {[a, b].map((s, i) => <figure key={i}><img src={url(`/api/img/${s.file}`)} alt={`第 ${s.seq} 次写的「${s.char}」`} loading="lazy" /><figcaption>第 {s.seq} 次</figcaption></figure>)}</li> })}</ul>
        : <p className="hint">同一个字写过两次以后，会出现在这里。</p>}</section>
      <section><h2>全部作业</h2><ul className="past">{done.map(a => <li key={a.id}><Link href={`/a/${a.id}/result`}><span>第 {a.seq} 次<small>{a.done_at?.slice(0, 10)}</small></span>
        <em>{items(a.id).filter(i => i.kind !== 'drill').map(i => i.char).join('')}</em><Stars n={stars(evaluations(a.analysis_id!))} /></Link></li>)}</ul></section>
    </>}
  </>
}
