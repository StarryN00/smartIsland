'use client'
import Link from 'next/link'
import { updateSave, useSave } from '@/lib/useSave'
import { Back, Logo, Sound, Star } from './Art'

/** 公共顶栏：所有页面的位置和结构一致 */
export function TopBar({ title, daysLeft }: { title?: string; daysLeft: number }) {
  const { points, voice, ready } = useSave()
  return <header className="bar">
    {title ? <><Link className="round" href="/" aria-label="回首页"><Back /></Link><h1 className="logo">{title}</h1></>
      : <h1 className="logo"><Logo />聪明岛</h1>}
    <Link className="chip" href="/register">游客<small>还能试玩 {daysLeft} 天</small></Link>
    <Link className="stars" href="/me" aria-label={`我有 ${points} 颗星，去伙伴屋`}><Star />{ready ? points : '…'}</Link>
    <button type="button" className="round" aria-label="声音" aria-pressed={voice} onClick={() => updateSave({ voice: !voice })}><Sound on={voice} /></button>
  </header>
}
