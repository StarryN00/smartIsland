import { url } from '@/lib/base'
import { redirect } from 'next/navigation'
import { Top } from '@/components/Bits'
import { ReviewForm } from '@/components/ReviewForm'
import { itemDims } from '@/lib/analyze'
import { requireAssignment, requireParent } from '@/lib/auth'
import { one } from '@/lib/db'
import { DIM, type DimId, PAGE_DIMS } from '@/lib/dims'
import { glyph } from '@/lib/glyph'
import { type Analysis, crops, evaluations, items, latestAnalysis, photos } from '@/lib/repo'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAssignment((await params).id)
  await requireParent(`/a/${a.id}/review`)
  const pics = photos(a.id)
  if (!pics.length || latestAnalysis(a.id)?.status === 'running') redirect(`/a/${a.id}`)
  const n = a.analysis_id ? one<Analysis>('SELECT * FROM analyses WHERE id = ?', a.analysis_id)! : null
  const ev = n ? evaluations(n.id) : [], cut = crops(a.id)
  const dim = (item: number | null) => (d: DimId) => ({ id: d, name: DIM[d].name, rule: DIM[d].rule, score: ev.find(e => e.item_id === item && e.dim === d)?.score ?? null })
  // 已有批改时只列出打过分的字，没看清的字不能凭空补分
  const list = items(a.id).filter(i => !n || ev.some(e => e.item_id === i.id))
  const loose = pics.filter(p => p.page === null)
  return <>
    <Top back={n ? `/a/${a.id}/result` : `/a/${a.id}`} label="返回" />
    <h1>{n ? '家长改分' : '家长批改'}</h1>
    <p className="lead">{n?.source === 'ai' ? 'AI 判断得不对的地方，改成你认为合适的分数。改动会影响下一份作业，也会告诉 AI 以后怎么打分。' : '5 分很好，4 分不错，3 分有问题，2 分问题明显，1 分要重点练。默认都是 4 分，只改你觉得不一样的。'}</p>
    {loose.length > 0 && <div className="photos">{loose.map((p, i) => <a key={p.id} href={url(`/api/img/${p.file}`)} target="_blank"><img src={url(`/api/img/${p.file}`)} alt={`作业照片 ${i + 1}`} /></a>)}</div>}
    <ReviewForm id={a.id} grid={a.grid} needReason={n?.source === 'ai'} page={PAGE_DIMS.map(dim(null))}
      rows={list.map(i => ({ id: i.id, char: i.char, stroke: i.stroke, data: glyph(i.char)!, mine: cut.get(i.id) ?? null, dims: itemDims(i).map(dim(i.id)) }))} />
  </>
}
