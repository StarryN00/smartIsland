import { url } from '@/lib/base'
import { notFound, redirect } from 'next/navigation'
import { swap } from '@/app/actions'
import { Top } from '@/components/Bits'
import { CharCard } from '@/components/CharCard'
import { Upload } from '@/components/Upload'
import { aiStatus } from '@/lib/ai'
import { getChar } from '@/lib/chars'
import { DIM } from '@/lib/dims'
import { notebookSvg } from '@/lib/sheet'
import { glyph } from '@/lib/glyph'
import { assignment, focusOf, items, latestAnalysis, photos, sheetInput, wordOf } from '@/lib/repo'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = assignment(Number((await params).id))
  if (!a) notFound()
  if (a.status === 'done') redirect(`/a/${a.id}/result`)
  const focus = focusOf(a), sent = photos(a.id), last = latestAnalysis(a.id)
  return <>
    <Top back={`/c/${a.child_id}`} label="返回" />
    <h1>第 {a.seq} 次练字</h1>
    {focus.length ? <section className="focus"><h2>这次重点练</h2><ul>{focus.map(d => <li key={d}><b>{DIM[d].name}</b>{DIM[d].tip}</li>)}</ul></section>
      : <p className="lead">{a.kind === 'diagnostic' ? '这次先看看你现在写得怎么样，照平时的样子写就好。' : '上次写得很好，这次练一些新字。'}</p>}
    <ul className="chars">{items(a.id).map(i => <CharCard key={i.id} data={glyph(i.char)!} char={i.char} pinyin={getChar(i.char)?.pinyin}
      grid={a.grid} only={i.stroke} times={a.repeats} word={wordOf(i)?.w} warmup={i.kind === 'warmup'} reason={a.kind === 'diagnostic' && i.kind !== 'school' ? '' : i.reason} />)}</ul>
    <p className="hint">点一个字，可以看它是怎么一笔一笔写出来的。</p>
    <section className="ways">
      <div className="panel"><h2>打印字帖写</h2><p>先描红，再自己写。拍照时四个黑方块都要拍到。</p><a className="btn" href={url(`/api/assignments/${a.id}/pdf`)} target="_blank">打开字帖</a></div>
      <div className="panel"><h2>写在自己的本子上</h2><p>一个字写一行，把一行写满。</p>
        <details><summary>看看本子上怎么写</summary><div className="notebook" role="img" aria-label="本子写法：红字是范字，空格自己写" dangerouslySetInnerHTML={{ __html: notebookSvg(sheetInput(a).items) }} />
          <small>红字是范字，空着的格子自己写。家长也可以照着用红笔把范字写在本子上。</small></details></div>
    </section>
    <section className="panel"><h2>写好了，拍照交作业</h2>
      <Upload id={a.id} photos={sent.map(({ id, file, page }) => ({ id, file, page }))} ready={aiStatus().ready}
        status={last?.status ?? 'none'} error={last?.status === 'failed' ? last.error : null} />
    </section>
    {!sent.length && <form action={swap.bind(null, a.id)} className="swap"><button className="link">换一份作业</button></form>}
  </>
}
