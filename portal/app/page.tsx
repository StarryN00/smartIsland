import { ACCOUNTS_READY, PROJECTS, SUBJECTS, type Project } from '@island/platform/registry'
import type { CSSProperties } from 'react'
import { Atom, Planet, ProjectArt, SubjectIcon } from '@/components/Art'
import { Hero, SudokuTag } from '@/components/Hero'
import { TopBar } from '@/components/TopBar'
import { requireTrial } from '@/lib/guest'

const vars = (v: Record<string, string>) => v as CSSProperties

// 进入项目会离开门户这个应用，所以用 <a>，不用 <Link>
function Card({ p }: { p: Project }) {
  const locked = p.guest === 'none' && ACCOUNTS_READY
  return <a className={`place on-${p.theme}`} data-theme={p.theme} href={locked ? '/register' : p.href}>
    {locked ? <span className="tag">注册后可玩</span> : p.id === 'sudoku' && <SudokuTag />}
    <ProjectArt id={p.id} /><h3>{p.name}</h3><p>{p.what} · {p.tip}</p>
  </a>
}

export default async function Home() {
  const trial = await requireTrial()
  return <main>
    <Planet /><Atom />
    <TopBar daysLeft={trial.daysLeft} />
    <Hero />
    {SUBJECTS.filter(s => !s.soon).map(s => {
      const list = PROJECTS.filter(p => p.subject === s.id)
      return <section key={s.id} className="subject" style={vars({ '--sc': s.color })}>
        <h2 className="sub-name"><SubjectIcon id={s.id} /><b>{s.name}</b><small>{list.length} 个项目</small></h2>
        <div className="items">
          {list.map(p => <Card key={p.id} p={p} />)}
          {s.upcoming?.map(n => <div key={n} className="place soon"><h3>{n}</h3><p>建设中</p></div>)}
        </div>
      </section>
    })}
    <p className="more"><b>更多科目</b>{SUBJECTS.filter(s => s.soon).map(s => <span key={s.id} style={vars({ '--sc': s.color })}>{s.name} · 即将开放</span>)}</p>
  </main>
}
