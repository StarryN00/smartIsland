'use client'
import { useMemo, useSyncExternalStore } from 'react'
import { patchSave, readSave, SAVE_KEY } from './save'

const listeners = new Set<() => void>()
const read = () => { try { return localStorage.getItem(SAVE_KEY) } catch { return null } }
function subscribe(fn: () => void) {
  listeners.add(fn)
  // storage：别的标签页改了；pageshow：从数独按返回键回来，页面可能是从缓存恢复的
  for (const e of ['storage', 'pageshow']) addEventListener(e, fn)
  return () => { listeners.delete(fn); for (const e of ['storage', 'pageshow']) removeEventListener(e, fn) }
}
/** 本机存档。服务器渲染时还不知道内容，ready 为 false */
export function useSave() {
  const text = useSyncExternalStore(subscribe, read, () => undefined)
  return useMemo(() => ({ ...readSave(text ?? null), ready: text !== undefined }), [text])
}
export function updateSave(p: Parameters<typeof patchSave>[1]) {
  try { localStorage.setItem(SAVE_KEY, patchSave(read(), p)) } catch { /* 存不进去就算了，不影响使用 */ }
  listeners.forEach(fn => fn())
}
