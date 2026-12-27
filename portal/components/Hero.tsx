'use client'
import Link from 'next/link'
import { buddies } from '@/lib/buddies'
import { useSave } from '@/lib/useSave'
import { BuddyPic } from './BuddyPic'

export function Hero({ name }: { name: string }) {
  const s = useSave(), next = buddies.list.find(b => b.need > s.points)
  const hour = s.ready ? new Date().getHours() : 12
  return <section className="hero">
    <Link className="mascot is-active" href="/me" aria-label={`${buddies.get(s.buddy).name}，去伙伴屋换伙伴`}>{s.ready && <BuddyPic id={s.buddy} />}</Link>
    <div className="bubble">
      <h2>{hour < 11 ? '早上好' : hour < 18 ? '你好呀' : '晚上好'}，{name}！<br />今天想<span className="hl">探索</span>什么？</h2>
      <p>{next ? `再得 ${next.need - s.points} 颗星，就能认识新伙伴啦。` : '所有伙伴都到齐啦！'}</p>
      {s.sudokuLevels > 0 && <a className="btn yellow small" href="/play/sudoku">继续玩数独</a>}
    </div>
    <a className="note" href="/play/sudoku#/game/sudoku/daily">
      <h3>今日任务</h3>
      <span className="task"><i className={s.sudokuDaily ? 'done' : ''} />数独 · 今日一题<b>{s.sudokuDaily ? '完成' : '+50'}</b></span>
    </a>
  </section>
}
/** 数独卡片角上的进度 */
export function SudokuTag({ guest }: { guest: boolean }) {
  const { sudokuLevels: n } = useSave()
  const text = n ? `闯过 ${n} 关` : guest ? '试玩中' : ''
  return text && <span className="tag">{text}</span>
}
