'use client'
import { createContext, createElement, startTransition, useContext, useMemo, useOptimistic, useSyncExternalStore } from 'react'
import { pickBuddy, setVoice } from '@/app/save-actions'
import { patchSave, readSave, SAVE_KEY } from './save'

type Patch = Parameters<typeof patchSave>[1]
const listeners = new Set<() => void>()
export const readLocal = () => { try { return localStorage.getItem(SAVE_KEY) } catch { return null } }
export const localChanged = () => listeners.forEach(fn => fn())
function subscribe(fn: () => void) {
  listeners.add(fn)
  // storage：别的标签页改了；pageshow：从数独按返回键回来，页面可能是从缓存恢复的
  for (const e of ['storage', 'pageshow']) addEventListener(e, fn)
  return () => { listeners.delete(fn); for (const e of ['storage', 'pageshow']) removeEventListener(e, fn) }
}
/** 这台设备上的游客存档。undefined 表示还在服务器渲染，不知道内容 */
export const useLocal = () => useSyncExternalStore(subscribe, readLocal, () => undefined)

const Account = createContext<{ text: string; update: (p: Patch) => void } | null>(null)
/** 登录后包在页面外面，下面的组件就改用账户里的存档 */
export function AccountSave({ text, children }: { text: string; children: React.ReactNode }) {
  const [now, patch] = useOptimistic(text, (t: string, p: Patch) => patchSave(t, p))
  // 先马上变样子，再存到服务器；没存上会自动变回来
  const update = (p: Patch) => startTransition(async () => {
    patch(p)
    if (p.buddy !== undefined) await pickBuddy(p.buddy)
    if (p.voice !== undefined) await setVoice(p.voice)
  })
  return createElement(Account, { value: { text: now, update } }, children)
}

/** 当前的存档和改它的方法。ready 为 false 时还没读到（时间也还是服务器的） */
export function useSave() {
  const account = useContext(Account), local = useLocal(), ready = local !== undefined
  const text = account ? account.text : local ?? null
  return useMemo(() => ({
    ...readSave(text), ready,
    update: account ? account.update : (p: Patch) => {
      try { localStorage.setItem(SAVE_KEY, patchSave(readLocal(), p)) } catch { /* 存不进去就算了，不影响使用 */ }
      localChanged()
    },
  }), [text, ready, account])
}
