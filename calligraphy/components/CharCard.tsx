'use client'
import { useState } from 'react'
import { Glyph, type GlyphData } from './Glyph'

export function CharCard({ data, char, pinyin, grid, only, times, word, warmup, reason }: {
  data: GlyphData; char: string; pinyin?: string; grid: 'tian' | 'mi'; only: number | null; times: number; word?: string; warmup: boolean; reason: string
}) {
  const [play, setPlay] = useState(0)
  return <li className="char-card">
    <button type="button" onClick={() => setPlay(p => p + 1)} aria-label={`看「${char}」的笔顺`}>
      <span className="pinyin">{warmup ? char : pinyin ?? ' '}</span>
      <Glyph data={data} grid={grid} only={only} play={play} label={char} />
    </button>
    <p className="times">{warmup ? '一格四条，写满一行' : word ? <>再写词语 <b>{word}</b></> : <>写 <b>{times}</b> 遍</>}</p>
    <p className="reason">{reason}</p>
  </li>
}
