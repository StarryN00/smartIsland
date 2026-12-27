'use client'
import { useActionState, useState } from 'react'
import type { FormState } from '@/app/actions'

function YesNo({ name, legend, value, note }: { name: string; legend: string; value: number; note: string }) {
  return <fieldset><legend>{legend}</legend><div className="pick">
    <label><input type="radio" name={name} value="1" defaultChecked={!!value} /><span>要</span></label>
    <label><input type="radio" name={name} value="0" defaultChecked={!value} /><span>不要</span></label>
  </div><small>{note}</small></fieldset>
}

const NAMES = ['一', '二', '三', '四', '五', '六']
export function ChildForm({ action, literacy, child, submit }: {
  action: (s: FormState, f: FormData) => Promise<FormState>
  literacy: Record<number, number>
  child?: { nickname: string; grade: number; literacy: number; char_count: number; repeats: number; grid: string; warmup: number; words: number }
  submit: string
}) {
  const [state, run, busy] = useActionState(action, {})
  const [grade, setGrade] = useState(child?.grade ?? 1)
  const [known, setKnown] = useState(String(child?.literacy ?? literacy[1]))
  const [name, setName] = useState(child?.nickname ?? '')
  return <form action={run} className="form">
    <label>昵称<input name="nickname" value={name} onChange={e => setName(e.target.value)} maxLength={12} required autoComplete="off" /></label>
    <fieldset><legend>年级</legend>
      <div className="pick">
        {NAMES.map((n, i) => <label key={n}><input type="radio" name="grade" value={i + 1} checked={grade === i + 1}
          onChange={() => { setGrade(i + 1); setKnown(String(literacy[i + 1])) }} /><span>{n}年级</span></label>)}
      </div>
    </fieldset>
    <label>会写多少字<input name="literacy" type="number" inputMode="numeric" min={100} max={3500} value={known} onChange={e => setKnown(e.target.value)} />
      <small>选年级后会自动填好，可以按孩子的实际情况改。练习只会用到这个范围里的字，从易到难。</small></label>
    {child && <>
      <div className="two">
        <label>每次练几个字<input name="char_count" type="number" min={5} max={20} defaultValue={child.char_count} /></label>
        <label>每个字写几遍<input name="repeats" type="number" min={3} max={8} defaultValue={child.repeats} /></label>
      </div>
      <fieldset><legend>格子</legend><div className="pick">
        <label><input type="radio" name="grid" value="tian" defaultChecked={child.grid !== 'mi'} /><span>田字格</span></label>
        <label><input type="radio" name="grid" value="mi" defaultChecked={child.grid === 'mi'} /><span>米字格</span></label>
      </div></fieldset>
      <YesNo name="warmup" legend="写字前先练控笔线条" value={child.warmup} note="横线、竖线、左斜、右斜各写一行。第一次摸底不练。" />
      <YesNo name="words" legend="每个字再配一个词语" value={child.words} note="词语上面有拼音格，写法和拼音田字格本一样。" />
      <small>这些改动从下一份作业开始生效。</small>
    </>}
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <button className="btn main" disabled={busy}>{submit}</button>
  </form>
}
