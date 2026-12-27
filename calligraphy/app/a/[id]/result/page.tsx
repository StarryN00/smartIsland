import { url } from '@/lib/base'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Stars, Top } from '@/components/Bits'
import { Start } from '@/components/Start'
import { isCharItem } from '@/lib/compose'
import { Glyph } from '@/components/Glyph'
import { one } from '@/lib/db'
import { DIM } from '@/lib/dims'
import { glyph } from '@/lib/glyph'
import { type Analysis, assignment, assignments, crops, evaluations, feedback, items, photos, stars } from '@/lib/repo'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = assignment(Number((await params).id))
  if (!a) notFound()
  if (!a.analysis_id) redirect(`/a/${a.id}`)
  const n = one<Analysis>('SELECT * FROM analyses WHERE id = ?', a.analysis_id)!
  const ev = evaluations(n.id), fb = new Map(feedback(n.id).map(f => [f.item_id, f])), cut = crops(a.id)
  const rows = items(a.id).map(i => {
    const s = ev.filter(e => e.item_id === i.id).sort((x, y) => x.score - y.score)
    return { ...i, avg: s.reduce((t, e) => t + e.score, 0) / (s.length || 1), low: s[0], n: s.length, f: fb.get(i.id) }
  }).filter(r => r.n)
  const good = rows.filter(isCharItem).sort((x, y) => y.avg - x.avg).slice(0, 3)
  // 最多指出三处，而且每处说不同的问题，不给孩子列一长串
  const fix: typeof rows = []
  for (const r of [...rows].sort((x, y) => x.low.score - y.low.score || x.avg - y.avg)) {
    if (fix.length < 3 && r.low.score < 4 && !good.includes(r) && !fix.some(f => f.low.dim === r.low.dim)) fix.push(r)
  }
  const missed = items(a.id).filter(i => !rows.some(r => r.id === i.id))
  // 字帖切出来的是一排格子，best 指出露出哪一格
  const Mine = ({ id, char, best = 1 }: { id: number; char: string; best?: number }) => cut.has(id)
    ? <img src={url(`/api/img/${cut.get(id)}`)} alt={`我写的「${char}」`} style={best > 1 ? { transform: `translateX(calc(var(--cell) * ${1 - best}))` } : undefined} /> : null
  return <>
    <Top back={`/c/${a.child_id}`} label="返回"><Link href={`/a/${a.id}/review`}>家长改分</Link></Top>
    <div className="praise"><Stars n={stars(ev)} /><h1>{n.praise || '写完一份作业，真棒！'}</h1></div>
    <section><h2>这几个字写得最好</h2><ul className="good">{good.map(r => <li key={r.id}>
      <div className="circled">{cut.has(r.id) ? <div className="one"><Mine id={r.id} char={r.char} best={r.f?.best ?? 1} /></div> : <Glyph data={glyph(r.char)!} grid={a.grid} label={r.char} />}</div>
      <p>{r.f?.praise || '写得真不错'}</p></li>)}</ul></section>
    {fix.length > 0 && <section><h2>下次注意{fix.length > 1 ? `这 ${fix.length} 点` : '这一点'}</h2><ul className="fix">{fix.map(r => <li key={r.id} className="panel">
      <h3>{DIM[r.low.dim].name}</h3>
      <div className="compare"><figure><Glyph data={glyph(r.char)!} grid={a.grid} only={r.stroke} label={`范字 ${r.char}`} /><figcaption>范字</figcaption></figure>
        {cut.has(r.id) && <figure><Mine id={r.id} char={r.char} /><figcaption>我写的</figcaption></figure>}</div>
      <p>{r.f?.problem && <>{r.f.problem}<br /></>}<b>{r.f?.tip || DIM[r.low.dim].tip}</b></p></li>)}</ul></section>}
    {missed.length > 0 && <p className="tipbar">照片里没看清这几个字，这次没有打分：{missed.map(i => i.char).join('、')}</p>}
    <details className="panel"><summary>看作业照片</summary><div className="photos">{photos(a.id).map((p, i) => <img key={p.id} src={url(`/api/img/${p.file}`)} alt={`作业照片 ${i + 1}`} loading="lazy" />)}</div></details>
    <Start childId={a.child_id} open={assignments(a.child_id).some(x => x.status === 'todo')} label="下一份练习" />
  </>
}
