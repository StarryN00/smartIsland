import { DEFAULT_NICKNAME, kids } from '@island/platform/auth'
import { untouched } from '@island/platform/play'
import { PROJECTS, SUBJECTS, type Project } from '@island/platform/registry'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { Atom, Planet, ProjectArt, SubjectIcon } from '@/components/Art'
import { Hero, SudokuTag } from '@/components/Hero'
import { GuestMerge } from '@/components/GuestMerge'
import { Saved } from '@/components/Saved'
import { TopBar } from '@/components/TopBar'
import { requireVisitor } from '@/lib/auth'

const vars = (v: Record<string, string>) => v as CSSProperties

// 进入项目会离开门户这个应用，所以用 <a>，不用 <Link>
function Card({ p, guest }: { p: Project; guest: boolean }) {
  const locked = guest && p.guest === 'none'
  return <a className={`place on-${p.theme}`} data-theme={p.theme} href={locked ? '/register' : p.href}>
    {locked ? <span className="tag">注册后可玩</span> : p.id === 'sudoku' && <SudokuTag guest={guest} />}
    <ProjectArt id={p.id} /><h3>{p.name}</h3><p>{p.what} · {p.tip}</p>
  </a>
}

export default async function Home() {
  const v = await requireVisitor()
  return <main><Saved v={v}>
    <Planet /><Atom />
    <TopBar kid={v.kid && { nickname: v.kid.nickname, avatar: v.kid.avatar }} daysLeft={v.daysLeft} />
    <Hero name={v.kid?.nickname ?? DEFAULT_NICKNAME} />
    {v.kid && untouched(v.kid.id) && <GuestMerge kid={v.kid.id} name={v.kid.nickname} ask={kids(v.kid.account_id).length > 1} />}
    {v.kid?.nickname === DEFAULT_NICKNAME && <p className="hello"><Link href="/parent">请家长给{DEFAULT_NICKNAME}起个名字</Link></p>}
    {SUBJECTS.filter(s => !s.soon).map(s => {
      const list = PROJECTS.filter(p => p.subject === s.id)
      return <section key={s.id} className="subject" style={vars({ '--sc': s.color })}>
        <h2 className="sub-name"><SubjectIcon id={s.id} /><b>{s.name}</b><small>{list.length} 个项目</small></h2>
        <div className="items">
          {list.map(p => <Card key={p.id} p={p} guest={!v.kid} />)}
          {s.upcoming?.map(n => <div key={n} className="place soon"><h3>{n}</h3><p>建设中</p></div>)}
        </div>
      </section>
    })}
    <p className="more"><b>更多科目</b>{SUBJECTS.filter(s => s.soon).map(s => <span key={s.id} style={vars({ '--sc': s.color })}>{s.name} · 即将开放</span>)}</p>
  </Saved></main>
}
