'use client'
import { useActionState, useState } from 'react'
import { begin, type FormState } from '@/app/actions'

/** 开始一份作业。还没出题时，家长可以先填学校在学的字 */
export function Start({ childId, open, label }: { childId: number; open: boolean; label: string }) {
  const [state, run, busy] = useActionState<FormState, FormData>(begin.bind(null, childId), {})
  const [text, setText] = useState('')
  return <form action={run} className="start">
    {!open && <label>学校在学的字（可以不填）
      <input name="wanted" value={text} onChange={e => setText(e.target.value)} maxLength={60} autoComplete="off" placeholder="例如：春 冬 吹 花" />
      <small>字和字之间空一格。想指定词语就连着写，例如：左 左手</small></label>}
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <button className="btn main big" disabled={busy}>{label}</button>
  </form>
}
