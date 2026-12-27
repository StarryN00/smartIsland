import { type DayStat, statsSince } from '@island/platform/play'
import { PROJECTS, SUBJECTS } from '@island/platform/registry'
import { dayKey } from '@/lib/save'

const minutes = (s: number) => s > 0 && s < 60 ? '不到 1' : String(Math.round(s / 60))
const sum = (l: DayStat[], k: 'points' | 'seconds') => l.reduce((t, r) => t + r[k], 0)

/** 最近七天，按科目汇总 */
export function Report({ kid }: { kid: number }) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d })
  const rows = statsSince(kid, dayKey(days[0]))
  const subjects = SUBJECTS.map(s => ({ s, list: rows.filter(r => PROJECTS.some(p => p.id === r.project && p.subject === s.id)) })).filter(x => x.list.length)
  return <div className="report"><h3>最近七天</h3>
    {!subjects.length ? <p>这几天还没有练习记录。</p> : <>
      <ul>{subjects.map(({ s, list }) => <li key={s.id}><b>{s.name}</b>练了 {minutes(sum(list, 'seconds'))} 分钟，得 {sum(list, 'points')} 颗星</li>)}</ul>
      <table><thead><tr><th>日期</th><th>时间</th><th>星星</th></tr></thead><tbody>{days.map(d => { const l = rows.filter(r => r.day === dayKey(d)); return <tr key={dayKey(d)}>
        <td>{d.getMonth() + 1}月{d.getDate()}日</td><td>{minutes(sum(l, 'seconds'))} 分钟</td><td>{sum(l, 'points')}</td></tr> })}</tbody></table></>}
    <p className="cap">书法暂时不计时间和星星，请在书法的「我的进步」里看。</p></div>
}
