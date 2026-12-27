import { notFound } from 'next/navigation'
import { saveChild } from '@/app/actions'
import { Top } from '@/components/Bits'
import { ChildForm } from '@/components/ChildForm'
import { aiStatus } from '@/lib/ai'
import { LITERACY } from '@/lib/chars'
import { DIM } from '@/lib/dims'
import { aiUsage, child, correctionRate, corrections } from '@/lib/repo'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const c = child(Number((await params).id))
  if (!c) notFound()
  const ai = aiStatus(), use = aiUsage(), log = corrections(c.id), rate = correctionRate(c.id)
  return <>
    <Top back={`/c/${c.id}`} label="返回" />
    <h1>家长设置</h1>
    <section className="panel"><h2>{c.nickname}的练习</h2><ChildForm action={saveChild.bind(null, c.id)} literacy={LITERACY} child={{ ...c }} submit="保存" /></section>
    <section className="panel"><h2>AI 批改</h2>
      {ai.ready ? <p>已开启，使用 {ai.model}。交作业时，照片会发给这个 AI 服务。</p>
        : <p>还没有开启，现在由家长手动批改。要开启的话，把项目里的 <code>.env.example</code> 复制成 <code>.env.local</code>，填好后重新启动。{ai.provider === 'openai' && '（AI_BASE_URL、AI_MODEL、AI_API_KEY 三项都要填）'}</p>}
      {use.n > 0 && <p>成功批改过 {use.n} 次，共用了 {((use.i ?? 0) + (use.o ?? 0)).toLocaleString()} 个 token。</p>}
    </section>
    <section className="panel"><h2>改分记录</h2>
      {!log.length ? <p>你改动 AI 的分数后，这里会记下原来几分、改成几分、为什么。</p> : <>
        <p>每次作业里被改动的比例：{rate.slice(-8).map(r => `第 ${r.seq} 次 ${Math.round((r.changed / r.total) * 100)}%`).join('，')}。比例越来越低，说明 AI 越来越准。</p>
        <div className="scroll"><table><thead><tr><th>作业</th><th>字</th><th>项目</th><th>AI</th><th>改为</th><th>为什么</th><th>谁</th><th>之后三次的平均分</th></tr></thead>
          <tbody>{log.map(r => <tr key={r.id}><td>第 {r.seq} 次</td><td>{r.char ?? '整页'}</td><td>{DIM[r.dim].name}</td><td>{r.old_score}</td><td>{r.new_score}</td><td>{r.reason}</td><td>{r.who}</td><td>{r.later?.toFixed(1) ?? '还没有'}</td></tr>)}</tbody></table></div></>}
    </section>
  </>
}
