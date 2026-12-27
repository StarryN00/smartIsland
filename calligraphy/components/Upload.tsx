'use client'
import { url } from '@/lib/base'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

interface Sent { id: number; file: string; page: number | null }

/** 在浏览器里把照片转成 JPEG（iPhone 的 HEIC 也能处理），顺便检查太暗和太糊 */
async function prepare(file: Blob, turn = 0): Promise<{ blob: Blob; warn: string | null; wide: boolean }> {
  const img = new Image()
  const src = URL.createObjectURL(file)
  // 不用 img.decode()：页面不在最前面时它会一直等，照片就卡在「正在打开」
  try { await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src }) } catch { URL.revokeObjectURL(src); throw new Error('打不开这张图片，换一张试试') }
  const k = Math.min(1, 3200 / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  const iw = Math.round(img.naturalWidth * k), ih = Math.round(img.naturalHeight * k)
  c.width = turn ? ih : iw; c.height = turn ? iw : ih
  const p = c.getContext('2d')!
  p.translate(c.width / 2, c.height / 2); p.rotate(turn * Math.PI / 2)
  p.drawImage(img, -iw / 2, -ih / 2, iw, ih)
  URL.revokeObjectURL(src)
  const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.9))
  if (!blob) throw new Error('照片处理失败，请重试')

  const s = 800 / Math.max(c.width, c.height), w = Math.round(c.width * s), h = Math.round(c.height * s)
  const t = document.createElement('canvas'); t.width = w; t.height = h
  const x = t.getContext('2d', { willReadFrequently: true })!
  x.drawImage(c, 0, 0, w, h)
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h)
  let sum = 0
  for (let i = 0; i < g.length; i++) sum += g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
  let m = 0, q = 0, n = 0
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const p = j * w + i, v = 4 * g[p] - g[p - 1] - g[p + 1] - g[p - w] - g[p + w]
    m += v; q += v * v; n++
  }
  const light = sum / g.length, sharp = q / n - (m / n) ** 2
  return { blob, wide: c.width > c.height, warn: light < 75 ? '照片有点暗，最好在亮一点的地方重拍。' : sharp < 25 ? '照片有点糊，最好拿稳了重拍一张。' : null }
}

export function Upload({ id, photos, ready, status: first, error: firstError }: {
  id: number; photos: Sent[]; ready: boolean; status: string; error: string | null
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<{ blob: Blob; url: string; warn: string | null; wide: boolean } | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(firstError ?? '')
  const [running, setRunning] = useState(first === 'running')
  const camera = useRef<HTMLInputElement>(null), album = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!running) return
    const t = setInterval(async () => {
      const r = await fetch(url(`/api/assignments/${id}/analyze`)).then(r => r.json()).catch(() => null)
      if (r?.status === 'done') { clearInterval(t); router.push(`/a/${id}/result`) }
      if (r?.status === 'failed') { setRunning(false); setError(r.error ?? '批改失败，请重试') }
    }, 2000)
    return () => clearInterval(t)
  }, [running, id, router])

  const drop = () => { if (draft) URL.revokeObjectURL(draft.url); setDraft(null) }
  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setError(''); setBusy('正在打开照片…'); drop()
    try { const p = await prepare(f); setDraft({ ...p, url: URL.createObjectURL(p.blob) }) } catch (x) { setError((x as Error).message) }
    setBusy('')
  }
  /** 往右转 90°（1）或往左转 90°（-1） */
  async function rotate(turn: 1 | -1) {
    if (!draft) return
    setError(''); setBusy('正在转照片…')
    try { const p = await prepare(draft.blob, turn); URL.revokeObjectURL(draft.url); setDraft({ ...p, url: URL.createObjectURL(p.blob) }) } catch (x) { setError((x as Error).message) }
    setBusy('')
  }
  async function call(url: string, init: RequestInit, msg: string) {
    setBusy(msg); setError('')
    try {
      const r = await fetch(url, init), j = await r.json()
      if (!r.ok) throw new Error(j.error)
      return true
    } catch (x) { setError(x instanceof TypeError ? '连不上网站，检查一下网络' : (x as Error).message); return false } finally { setBusy('') }
  }
  async function send() {
    const f = new FormData()
    f.append('file', draft!.blob, 'photo.jpg')
    if (await call(url(`/api/assignments/${id}/photos`), { method: 'POST', body: f }, '正在上传…')) { drop(); router.refresh() }
  }
  const remove = async (p: number) => { if (await call(url(`/api/photos/${p}`), { method: 'DELETE' }, '正在删除…')) router.refresh() }
  const analyze = async () => { if (await call(url(`/api/assignments/${id}/analyze`), { method: 'POST' }, '正在交作业…')) setRunning(true) }

  if (running) return <div className="waiting" role="status"><span className="pen" aria-hidden />老师正在一个字一个字地看，大约要一分钟</div>
  return <div className="upload">
    {/* 不加 multiple：一张一张确认清楚，比一次传一堆更可靠 */}
    <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={choose} />
    <input ref={album} type="file" accept="image/*" hidden onChange={choose} />
    {photos.length > 0 && <ul className="thumbs">{photos.map((p, i) => <li key={p.id}>
      <img src={url(`/api/img/${p.file}`)} alt={`第 ${i + 1} 张作业照片`} />
      <span>{p.page ? `字帖第 ${p.page} 页，已对准格子` : '整页照片'}</span>
      <button type="button" className="link" disabled={!!busy} onClick={() => remove(p.id)}>删除重拍</button>
    </li>)}</ul>}
    {draft ? <div className="draft">
      <img src={draft.url} alt="准备上传的照片" />
      {draft.warn && <p className="warn">{draft.warn}</p>}
      {draft.wide && <p className="warn">照片是横着的。如果字躺着，先转正，这样看得更准。</p>}
      <div className="row"><button type="button" className="btn" onClick={() => rotate(-1)} disabled={!!busy}>向左转</button>
        <button type="button" className="btn" onClick={() => rotate(1)} disabled={!!busy}>向右转</button></div>
      <div className="row"><button type="button" className="btn main" onClick={send} disabled={!!busy}>就用这张</button>
        <button type="button" className="btn" onClick={drop} disabled={!!busy}>重拍</button></div>
    </div> : <div className="row">
      <button type="button" className={photos.length ? 'btn' : 'btn main'} onClick={() => camera.current!.click()} disabled={!!busy}>{photos.length ? '再拍一张' : '拍照'}</button>
      <button type="button" className="btn" onClick={() => album.current!.click()} disabled={!!busy}>从相册选</button>
    </div>}
    {photos.length > 0 && !draft && (ready
      ? <div className="row"><button type="button" className="btn main" onClick={analyze} disabled={!!busy}>交作业</button><a className="link" href={url(`/a/${id}/review`)}>家长来批改</a></div>
      : <div className="row"><a className="btn main" href={url(`/a/${id}/review`)}>请家长批改</a></div>)}
    {busy && <p role="status">{busy}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </div>
}
