'use client'
import { useEffect } from 'react'

/** 账户删除后，把这台设备上属于账户的存档也清掉。游客自己的存档（smart-island:v1）不动 */
export function Forget() {
  useEffect(() => {
    try { for (const k of Object.keys(localStorage)) if (/^smart-island:(draft:|queue:|v1:merged$)/.test(k)) localStorage.removeItem(k) } catch { /* 读不了就算了 */ }
  }, [])
  return null
}
