'use client'
import { useEffect, useId, useRef, useState } from 'react'

export interface GlyphData { strokes: string[]; medians: [number, number][][] }

export function Grid({ grid }: { grid: 'tian' | 'mi' }) {
  return <g className="grid-lines">
    <path d="M0 512H1024M512 0V1024" />
    {grid === 'mi' && <path d="M0 0L1024 1024M1024 0L0 1024" />}
    <rect x="6" y="6" width="1012" height="1012" />
  </g>
}

/** 田字格里的范字。play 变化时按笔顺重写一遍 */
export function Glyph({ data, grid = 'tian', only = null, play = 0, label }: {
  data: GlyphData; grid?: 'tian' | 'mi'; only?: number | null; play?: number; label: string
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [step, setStep] = useState<number | null>(null)
  const line = useRef<SVGPathElement>(null)

  useEffect(() => {
    if (!play) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setStep(0)
  }, [play])

  useEffect(() => {
    if (step === null) return
    if (step >= data.strokes.length) { setStep(null); return }
    const el = line.current!, len = el.getTotalLength()
    const ms = 260 + len * 0.7
    const a = el.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' })
    el.style.strokeDasharray = `${len} ${len + 300}`
    const t = setTimeout(() => setStep(s => (s === null ? null : s + 1)), ms + 180)
    return () => { a.cancel(); clearTimeout(t) }
  }, [step, data])

  return <svg viewBox="0 0 1024 1024" className="glyph" role="img" aria-label={label}>
    <Grid grid={grid} />
    <g transform="translate(82 82) scale(.84)">
      {data.strokes.map((d, i) => {
        const pending = step !== null && i >= step
        return <path key={i} d={d} className={pending || (only !== null && only !== i) ? 'faint' : 'ink'} />
      })}
      {step !== null && step < data.strokes.length && <>
        <clipPath id={`${id}-${step}`}><path d={data.strokes[step]} /></clipPath>
        <path key={step} ref={line} clipPath={`url(#${id}-${step})`} className="brush"
          d={'M' + data.medians[step].map(p => p.join(' ')).join('L')} />
      </>}
    </g>
  </svg>
}
