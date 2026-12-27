'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { readSave, SAVE_KEY } from '@/lib/save'
import { localChanged, readLocal, useLocal } from '@/lib/useSave'

/** file 是单机版「备份进度」存下来的文件内容；不给就用这台设备上的游客存档。成功返回 null */
async function send(kid: number, replace: boolean, file?: string): Promise<string | null> {
  const text = file ?? readLocal()
  if (!text) return null
  let legacy: unknown
  try { legacy = JSON.parse(text) } catch { return '这个文件不是聪明岛的备份' }
  try {
    const r = await fetch('/api/guest/merge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: 'sudoku', kid, legacy, replace }) })
    const j = await r.json() as { merged?: boolean; error?: string }
    if (!r.ok) return j.error ?? '没有成功，请再试一次'
    if (!j.merged) return '这份进度已经并入过了'
    if (file !== undefined) return null
    // 改个名字留着，不删除
    localStorage.setItem(`${SAVE_KEY}:merged`, text); localStorage.removeItem(SAVE_KEY)
    localChanged()
    return null
  } catch { return '没有成功，检查一下网络' }
}
/** 本机有没有值得并入的游客进度 */
function useGuest() {
  const s = readSave(useLocal() ?? null)
  return s.points > 0 || s.sudokuLevels > 0 ? s : null
}

/** 首页：孩子还没在账户里玩过时，把这台设备上的游客进度并进来。只有一个孩子就直接并，有几个孩子先问一声 */
export function GuestMerge({ kid, name, ask }: { kid: number; name: string; ask: boolean }) {
  const router = useRouter(), guest = useGuest(), started = useRef(false), [no, setNo] = useState(false), [error, setError] = useState('')
  const go = async () => { const e = await send(kid, false); setError(e ?? ''); if (!e) router.refresh() }
  useEffect(() => { if (guest && !ask && !started.current) { started.current = true; void go() } })
  if (!guest || no) return null
  if (!ask) return error ? <p className="hello" role="status">{error}</p> : null
  return <div className="ask" role="group" aria-label="并入进度"><p>这台设备上有 {guest.points} 颗星的进度，是{name}玩的吗？</p>
    <button type="button" className="btn small yellow" onClick={go}>是，给{name}</button><button type="button" className="btn small plain" onClick={() => setNo(true)}>不是</button>
    {error && <p className="error" role="alert">{error}</p>}</div>
}
/** 家长中心：孩子已经有进度时，用这台设备上的换掉 */
export function ReplaceProgress({ kid, name, points }: { kid: number; name: string; points: number }) {
  const router = useRouter(), guest = useGuest(), [text, setText] = useState('')
  const go = async (file?: string) => {
    if (!confirm(`用它换掉${name}现在的数独进度吗？关卡和记录都会换掉。${name}现在有 ${points} 颗星，星星不会变少。`)) return
    const e = await send(kid, true, file)
    setText(e ?? '换好了。')
    if (!e) router.refresh()
  }
  return <div className="replace">
    {guest && <><p>这台设备上还有一份游客进度：{guest.points} 颗星，闯过 {guest.sudokuLevels} 关。</p>
      <button type="button" className="btn plain" onClick={() => go()}>给{name}用这份进度</button></>}
    <label className="import">导入单机版数独的备份
      <input type="file" accept=".json,application/json" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await go(await f.text()) }} />
      <small>在单机版的「家长入口」里点「备份进度」，就能得到这个文件。</small></label>
    {text && <p role="status">{text}</p>}</div>
}
