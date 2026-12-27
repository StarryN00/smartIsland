'use client'
import { url } from '@/lib/base'
import { startTransition, useActionState, useState } from 'react'
import { type FormState, review } from '@/app/actions'
import { Glyph, type GlyphData } from './Glyph'

interface Row { id: number; char: string; stroke: number | null; data: GlyphData; mine: string | null; dims: { id: string; name: string; score: number | null; rule: string }[] }

function Score({ name, label, rule, value }: { name: string; label: string; rule: string; value: number }) {
  return <fieldset className="score"><legend title={rule}>{label}</legend>
    {[1, 2, 3, 4, 5].map(n => <label key={n}><input type="radio" name={name} value={n} defaultChecked={n === value} /><span>{n}</span></label>)}
  </fieldset>
}

export function ReviewForm({ id, rows, page, grid, needReason }: {
  id: number; rows: Row[]; page: Row['dims']; grid: 'tian' | 'mi'; needReason: boolean
}) {
  const [state, run, busy] = useActionState<FormState, FormData>(review.bind(null, id), {})
  const [who, setWho] = useState('')
  const [reason, setReason] = useState('')
  // React 会在提交后清空表单，用 onSubmit 自己提交可以保留已经打好的分
  return <form className="review" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)) }}>
    {rows.map(r => <section key={r.id} className="review-row">
      <div className="compare">
        <Glyph data={r.data} grid={grid} only={r.stroke} label={`范字 ${r.char}`} />
        {r.mine && <img src={url(`/api/img/${r.mine}`)} alt={`孩子写的「${r.char}」`} />}
      </div>
      <div className="scores">{r.dims.map(d => <Score key={d.id} name={`s:${r.id}:${d.id}`} label={d.name} rule={d.rule} value={d.score ?? 4} />)}</div>
    </section>)}
    <section className="review-row"><h2>整页</h2>
      <div className="scores">{page.map(d => <Score key={d.id} name={`s:page:${d.id}`} label={d.name} rule={d.rule} value={d.score ?? 4} />)}</div></section>
    <div className="sticky">
      {needReason && <div className="two">
        <label>为什么改<input name="reason" value={reason} onChange={e => setReason(e.target.value)} maxLength={200} placeholder="例如：一年级能写到这样就很好了" /></label>
        <label>谁改的<input name="who" value={who} onChange={e => setWho(e.target.value)} maxLength={12} placeholder="家长" /></label>
      </div>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="btn main" disabled={busy}>{busy ? '正在保存…' : needReason ? '保存改动' : '批改完成'}</button>
    </div>
  </form>
}
