import type { DimId } from './dims'

export const DECAY = 0.7 // 每多一次新作业，旧成绩的分量打七折
export const WEAK_BELOW = 4 // 低于 4 分算薄弱

export interface ScoreRow { seq: number; char: string | null; dim: DimId; score: number }
export interface DimState { dim: DimId; score: number; times: number; trend: number }

/** 由历史评分算出每个维度的累计得分。每次都从头算，家长改分后会自动生效 */
export function dimProfile(rows: ScoreRow[]): DimState[] {
  const byDim = new Map<DimId, Map<number, number[]>>()
  for (const r of rows) {
    const seqs = byDim.get(r.dim) ?? new Map<number, number[]>()
    byDim.set(r.dim, seqs)
    seqs.set(r.seq, [...(seqs.get(r.seq) ?? []), r.score])
  }
  return [...byDim].map(([dim, seqs]) => {
    let sum = 0, weight = 0
    const means = [...seqs].sort((a, b) => a[0] - b[0]).map(([, s]) => s.reduce((a, b) => a + b, 0) / s.length)
    for (const m of means) { sum = sum * DECAY + m; weight = weight * DECAY + 1 }
    return { dim, score: sum / weight, times: means.length, trend: means[means.length - 1] - means[0] }
  }).sort((a, b) => a.score - b.score)
}

export const weakest = (p: DimState[], n = 3) => p.filter(d => d.score < WEAK_BELOW).slice(0, n)

/** 每个字最近一次的平均分，写得最差的排前面 */
export function charHistory(rows: ScoreRow[]) {
  const m = new Map<string, Map<number, number[]>>()
  for (const r of rows) {
    if (!r.char) continue
    const seqs = m.get(r.char) ?? new Map<number, number[]>()
    m.set(r.char, seqs)
    seqs.set(r.seq, [...(seqs.get(r.seq) ?? []), r.score])
  }
  return [...m].map(([char, seqs]) => {
    const seq = Math.max(...seqs.keys())
    const s = seqs.get(seq)!
    return { char, seq, score: s.reduce((a, b) => a + b, 0) / s.length }
  }).sort((a, b) => a.score - b.score)
}
