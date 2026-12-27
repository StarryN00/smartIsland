'use client'
import { buddies } from '@/lib/buddies'
import { updateSave, useSave } from '@/lib/useSave'
import { BuddyPic } from './BuddyPic'

export function BuddyHouse() {
  const { points, buddy, ready } = useSave()
  const known = buddies.unlocked(points), next = buddies.list.find(b => b.need > points)
  if (!ready) return null
  return <>
    <h2 className="bhead">已经认识 {known.length} 位伙伴{next ? <>，<span className="hl">再得 {next.need - points} 颗星</span>认识下一位</> : '，全都到齐啦！'}</h2>
    <div className="buddies">{buddies.list.map(b => {
      const open = points >= b.need, picked = b.id === buddy
      return <button key={b.id} type="button" disabled={!open} aria-pressed={picked} onClick={() => updateSave({ buddy: b.id })}
        className={`bcard t${b.tier} ${open ? '' : 'locked is-quiet'} ${picked ? 'picked is-active' : ''}`}>
        <BuddyPic id={b.id} /><b>{open ? b.name : '？？'}</b><em>{buddies.tiers[b.tier]}</em>
        <small>{!open ? `还差 ${b.need - points} 颗星` : picked ? '正在陪你' : '选它'}</small>
      </button>
    })}</div>
  </>
}
