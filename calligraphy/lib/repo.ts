// 所有读写数据库的业务操作
import { LITERACY } from './chars'
import { compose, isCharItem } from './compose'
import { all, one, run, tx } from './db'
import { DIM, type DimId, isDim } from './dims'
import { type ScoreRow } from './profile'
import type { SheetInput } from './sheet'
import { parseWanted, type Word } from './words'

export interface Child { id: number; nickname: string; grade: number; literacy: number; char_count: number; repeats: number; grid: 'tian' | 'mi'; warmup: number; words: number }
export interface Assignment {
  id: number; kid_id: number; seq: number; kind: 'diagnostic' | 'targeted'; status: 'todo' | 'done'
  focus: string; repeats: number; grid: 'tian' | 'mi'; grade: number; analysis_id: number | null; created_at: string; done_at: string | null
}
export interface Item { id: number; assignment_id: number; idx: number; char: string; kind: string; dim: DimId | null; stroke: number | null; reason: string; word: string | null }
export interface Photo { id: number; assignment_id: number; file: string; page: number | null }
export interface Analysis { id: number; assignment_id: number; status: 'running' | 'done' | 'failed'; source: 'ai' | 'parent'; model: string | null; error: string | null; praise: string | null; tokens_in: number | null; tokens_out: number | null; created_at: string }
export interface Evaluation { item_id: number | null; dim: DimId; score: number }
export interface Feedback { item_id: number; praise: string | null; problem: string | null; tip: string | null; best: number | null }

/** 孩子的书法档案。没建过档案时返回 undefined。id 就是平台里孩子的 id */
export const child = (kidId: number) => one<Child>(`SELECT k.id, k.nickname, COALESCE(k.grade, 1) grade, p.literacy, p.char_count, p.repeats, p.grid, p.warmup, p.words
  FROM calligraphy_profiles p JOIN kids k ON k.id = p.kid_id WHERE k.id = ? AND k.deleted_at IS NULL`, kidId)

// 按 id 或文件名取数据时，只用下面这几个，它们会确认数据属于这个账户的孩子
const MINE = 'JOIN kids k ON k.id = a.kid_id AND k.deleted_at IS NULL AND k.account_id = ?'
export const myAssignment = (accountId: number, id: number) => one<Assignment>(`SELECT a.* FROM assignments a ${MINE} WHERE a.id = ?`, accountId, id)
export const myPhoto = (accountId: number, id: number) => one<Photo>(`SELECT p.* FROM photos p JOIN assignments a ON a.id = p.assignment_id ${MINE} WHERE p.id = ?`, accountId, id)
export const isMyImage = (accountId: number, file: string) => !!one(`SELECT 1 FROM (SELECT assignment_id, file FROM photos UNION ALL SELECT assignment_id, file FROM crops) f
  JOIN assignments a ON a.id = f.assignment_id ${MINE} WHERE f.file = ?`, accountId, file)

const clamp = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? Math.min(hi, Math.max(lo, n)) : dflt
}
/** 整理表单里的练习设置，越界的值收回合理范围 */
export function cleanProfile(f: Record<string, unknown>) {
  const grade = clamp(f.grade, 1, 6, 1)
  return {
    grade,
    literacy: clamp(f.literacy, 100, 3500, LITERACY[grade]),
    char_count: clamp(f.char_count, 5, 20, grade <= 2 ? 8 : grade <= 4 ? 10 : 12),
    repeats: clamp(f.repeats, 3, 8, grade <= 2 ? 5 : 4),
    grid: f.grid === 'mi' ? 'mi' as const : 'tian' as const,
    warmup: clamp(f.warmup, 0, 1, grade <= 2 ? 1 : 0),
    words: clamp(f.words, 0, 1, 1),
  }
}
/** 新建或更新书法档案。年级是全站共用的，存回孩子档案 */
export function saveProfile(kidId: number, f: Record<string, unknown>) {
  const c = cleanProfile(f)
  tx(() => {
    run('UPDATE kids SET grade = ? WHERE id = ?', c.grade, kidId)
    run(`INSERT INTO calligraphy_profiles (kid_id, literacy, char_count, repeats, grid, warmup, words) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT (kid_id) DO UPDATE SET literacy=excluded.literacy, char_count=excluded.char_count, repeats=excluded.repeats, grid=excluded.grid, warmup=excluded.warmup, words=excluded.words`,
      kidId, c.literacy, c.char_count, c.repeats, c.grid, c.warmup, c.words)
  })
}

export const assignment = (id: number) => one<Assignment>('SELECT * FROM assignments WHERE id = ?', id)
export const assignments = (childId: number) => all<Assignment>('SELECT * FROM assignments WHERE kid_id = ? ORDER BY seq DESC', childId)
export const items = (id: number) => all<Item>('SELECT * FROM items WHERE assignment_id = ? ORDER BY idx', id)
export const photos = (id: number) => all<Photo>('SELECT * FROM photos WHERE assignment_id = ? ORDER BY id', id)
export const crops = (id: number) => new Map(all<{ item_id: number; file: string }>('SELECT item_id, file FROM crops WHERE assignment_id = ?', id).map(r => [r.item_id, r.file]))
export const focusOf = (a: Assignment) => (JSON.parse(a.focus) as string[]).filter(isDim)
export const latestAnalysis = (id: number) => one<Analysis>('SELECT * FROM analyses WHERE assignment_id = ? ORDER BY id DESC LIMIT 1', id)
export const evaluations = (analysisId: number) => all<Evaluation>('SELECT item_id, dim, score FROM evaluations WHERE analysis_id = ? ORDER BY id', analysisId)
export const feedback = (analysisId: number) => all<Feedback>('SELECT item_id, praise, problem, tip, best FROM feedback WHERE analysis_id = ?', analysisId)

export const wordOf = (i: Item) => (i.word ? JSON.parse(i.word) as Word : null)

/** 一个孩子全部已生效的评分。控笔热身比写字容易，不算进薄弱项，免得把字里的问题盖住 */
export const history = (childId: number) => all<ScoreRow>(`
  SELECT a.seq, i.char, e.dim, e.score FROM assignments a
  JOIN evaluations e ON e.analysis_id = a.analysis_id
  LEFT JOIN items i ON i.id = e.item_id AND i.kind <> 'drill'
  WHERE a.kid_id = ? AND a.status = 'done'
    AND NOT EXISTS (SELECT 1 FROM items w WHERE w.id = e.item_id AND w.kind = 'warmup') ORDER BY a.seq, e.id`, childId)

/** 取当前没写完的作业；没有就按薄弱项出一份新的。wanted 是家长填的学校在学的字 */
export function currentAssignment(childId: number, wanted = ''): number {
  const school = parseWanted(wanted)
  return tx(() => {
    const open = one<{ id: number }>(`SELECT id FROM assignments WHERE kid_id = ? AND status = 'todo' ORDER BY seq DESC`, childId)
    if (open) return open.id
    const c = child(childId)
    if (!c) throw new Error('没有找到这个孩子')
    return create(c, school)
  })
}

function create(c: Child, wanted: { char: string; word: Word | null }[]): number {
  const list = all<{ id: number }>('SELECT id FROM assignments WHERE kid_id = ? ORDER BY seq DESC', c.id)
  const past = list.map(a => items(a.id).filter(isCharItem).map(i => i.char))
  const plan = compose({ literacy: c.literacy, count: c.char_count, history: history(c.id), past, wanted, warmup: !!c.warmup, words: !!c.words })
  const seq = (one<{ m: number | null }>('SELECT MAX(seq) m FROM assignments WHERE kid_id = ?', c.id)?.m ?? 0) + 1
  const id = run('INSERT INTO assignments (kid_id, seq, kind, focus, repeats, grid, grade) VALUES (?,?,?,?,?,?,?)',
    c.id, seq, plan.kind, JSON.stringify(plan.focus), c.repeats, c.grid, c.grade)
  plan.items.forEach((i, idx) => run('INSERT INTO items (assignment_id, idx, char, kind, dim, stroke, reason, word) VALUES (?,?,?,?,?,?,?,?)',
    id, idx, i.char, i.kind, i.dim, i.stroke, i.reason, i.word && JSON.stringify(i.word)))
  return id
}

/** 换一份：只有还没交照片的作业能换 */
export function replaceAssignment(id: number): number {
  return tx(() => {
    const a = assignment(id)
    if (!a) throw new Error('没有找到这份作业')
    if (a.status !== 'todo' || photos(id).length) throw new Error('已经交过照片的作业不能换')
    // 家长指定的字要留着，只换其他的
    const school = items(id).filter(i => i.kind === 'school').map(i => ({ char: i.char, word: wordOf(i) }))
    run('DELETE FROM assignments WHERE id = ?', id)
    return create(child(a.kid_id)!, school)
  })
}

export function sheetInput(a: Assignment): SheetInput {
  return {
    assignmentId: a.id, seq: a.seq, nickname: child(a.kid_id)!.nickname, date: a.created_at.slice(0, 10),
    focus: focusOf(a).map(d => DIM[d].name), grade: a.grade, repeats: a.repeats, grid: a.grid,
    items: items(a.id).map(i => ({ id: i.id, char: i.char, stroke: i.stroke, word: wordOf(i), warmup: i.kind === 'warmup' })),
  }
}

export interface Result {
  source: 'ai' | 'parent'; model: string | null; praise: string | null; raw: string | null
  tokensIn: number | null; tokensOut: number | null
  scores: Evaluation[]; feedback: Feedback[]
}
/** 保存批改结果并让它生效 */
export function saveResult(assignmentId: number, analysisId: number, r: Result) {
  tx(() => {
    run(`UPDATE analyses SET status='done', error=NULL, source=?, model=?, praise=?, raw=?, tokens_in=?, tokens_out=? WHERE id=?`,
      r.source, r.model, r.praise, r.raw, r.tokensIn, r.tokensOut, analysisId)
    for (const s of r.scores) run('INSERT INTO evaluations (analysis_id, item_id, dim, score) VALUES (?,?,?,?)', analysisId, s.item_id, s.dim, s.score)
    for (const f of r.feedback) run('INSERT INTO feedback (analysis_id, item_id, praise, problem, tip, best) VALUES (?,?,?,?,?,?)', analysisId, f.item_id, f.praise, f.problem, f.tip, f.best)
    run(`UPDATE assignments SET status='done', analysis_id=?, done_at=COALESCE(done_at, datetime('now','localtime')) WHERE id=?`, analysisId, assignmentId)
  })
}

export interface ReviewScore { item_id: number | null; dim: string; score: number }
/**
 * 家长批改。没有批改结果时直接保存；已有结果时只改动过的分数，并把
 * 「原来几分、改成几分、为什么」记进修正日志
 */
export function parentReview(assignmentId: number, scores: ReviewScore[], reason: string, who: string) {
  const a = assignment(assignmentId)
  if (!a) throw new Error('没有找到这份作业')
  const ids = new Set(items(assignmentId).map(i => i.id))
  const good = scores.filter((s): s is Evaluation =>
    isDim(s.dim) && Number.isInteger(s.score) && s.score >= 1 && s.score <= 5 && (s.item_id === null || ids.has(s.item_id)))
  if (!good.length || good.length !== scores.length) throw new Error('分数不完整或不正确')
  if (latestAnalysis(assignmentId)?.status === 'running') throw new Error('正在批改，请等一会儿再改分')

  if (!a.analysis_id) {
    const id = run(`INSERT INTO analyses (assignment_id, status, source) VALUES (?, 'running', 'parent')`, assignmentId)
    saveResult(assignmentId, id, { source: 'parent', model: null, praise: null, raw: null, tokensIn: null, tokensOut: null, scores: good, feedback: [] })
    return
  }
  const analysisId = a.analysis_id
  const now = evaluations(analysisId)
  const key = (s: { item_id: number | null; dim: string }) => `${s.item_id}:${s.dim}`
  const old = new Map(now.map(s => [key(s), s.score]))
  const changed = good.filter(s => old.get(key(s)) !== s.score)
  if (!changed.length) return
  const from = one<Analysis>('SELECT * FROM analyses WHERE id = ?', analysisId)!
  if (from.source === 'ai' && !reason.trim()) throw new Error('请写一句为什么改，AI 以后会参考')
  tx(() => {
    for (const s of changed) {
      const before = old.get(key(s))
      if (before === undefined) {
        run('INSERT INTO evaluations (analysis_id, item_id, dim, score) VALUES (?,?,?,?)', analysisId, s.item_id, s.dim, s.score)
        continue
      }
      run('UPDATE evaluations SET score = ? WHERE analysis_id = ? AND item_id IS ? AND dim = ?', s.score, analysisId, s.item_id, s.dim)
      if (from.source === 'ai') run('INSERT INTO corrections (analysis_id, item_id, dim, old_score, new_score, reason, who, model, grade) VALUES (?,?,?,?,?,?,?,?,?)',
        analysisId, s.item_id, s.dim, before, s.score, reason.trim().slice(0, 200), who.trim().slice(0, 12) || '家长', from.model, a.grade)
    }
  })
}

export interface Correction { id: number; char: string | null; dim: DimId; old_score: number; new_score: number; reason: string; who: string; model: string | null; seq: number; created_at: string; later: number | null }
/** 修正日志，later 是之后几次作业里同一维度的平均分，用来回看谁判断得准 */
export const corrections = (childId: number, limit = 50) => all<Correction>(`
  SELECT c.*, i.char, a.seq, (
    SELECT AVG(e.score) FROM assignments b JOIN evaluations e ON e.analysis_id = b.analysis_id
    WHERE b.kid_id = a.kid_id AND b.seq > a.seq AND b.seq <= a.seq + 3 AND e.dim = c.dim
  ) later
  FROM corrections c JOIN analyses n ON n.id = c.analysis_id JOIN assignments a ON a.id = n.assignment_id
  LEFT JOIN items i ON i.id = c.item_id WHERE a.kid_id = ? ORDER BY c.id DESC LIMIT ?`, childId, limit)

/** 每次 AI 批改里，家长改动的比例 */
export const correctionRate = (childId: number) => all<{ seq: number; total: number; changed: number }>(`
  SELECT a.seq, (SELECT COUNT(*) FROM evaluations e WHERE e.analysis_id = n.id) total,
    (SELECT COUNT(DISTINCT COALESCE(c.item_id, 0) || c.dim) FROM corrections c WHERE c.analysis_id = n.id) changed
  FROM assignments a JOIN analyses n ON n.id = a.analysis_id
  WHERE a.kid_id = ? AND n.source = 'ai' ORDER BY a.seq`, childId)

export const aiUsage = (childId: number) => one<{ n: number; i: number | null; o: number | null }>(`
  SELECT COUNT(*) n, SUM(n.tokens_in) i, SUM(n.tokens_out) o FROM analyses n JOIN assignments a ON a.id = n.assignment_id
  WHERE a.kid_id = ? AND n.source = 'ai' AND n.status = 'done'`, childId)!
/** 今天用了几次 AI 批改，失败的也算（照片已经发出去了） */
export const aiToday = (childId: number) => one<{ n: number }>(`
  SELECT COUNT(*) n FROM analyses n JOIN assignments a ON a.id = n.assignment_id
  WHERE a.kid_id = ? AND n.source = 'ai' AND n.created_at >= date('now','localtime')`, childId)!.n

/** 一份作业的星星：1 到 3 颗 */
export function stars(scores: { score: number }[]): number {
  if (!scores.length) return 1
  const avg = scores.reduce((t, s) => t + s.score, 0) / scores.length
  return avg >= 4.2 ? 3 : avg >= 3.2 ? 2 : 1
}

/** 最近三次平均都在 4.2 分以上，就建议扩大识字量 */
export function suggestLiteracy(c: Child, h: ScoreRow[]): number | null {
  const seqs = [...new Set(h.map(r => r.seq))].sort((a, b) => b - a).slice(0, 3)
  if (seqs.length < 3 || c.literacy >= 3500) return null
  const ok = seqs.every(s => { const r = h.filter(x => x.seq === s); return r.reduce((t, x) => t + x.score, 0) / r.length >= 4.2 })
  return ok ? Math.min(3500, c.literacy + 100) : null
}

/** 导出一个孩子的书法数据。照片只列文件名 */
export function exportKid(kidId: number) {
  const { id: _, nickname: __, ...profile } = child(kidId) ?? { id: 0, nickname: '' }
  return {
    profile: Object.keys(profile).length ? profile : null,
    assignments: assignments(kidId).reverse().map(({ kid_id: _, analysis_id, focus, ...a }) => ({
      ...a, focus: JSON.parse(focus) as string[],
      items: items(a.id).map(({ assignment_id: _, word, ...i }) => ({ ...i, word: word && (JSON.parse(word) as Word).w })),
      photos: photos(a.id).map(p => p.file),
      result: analysis_id === null ? null : {
        ...one<object>('SELECT source, model, praise, created_at FROM analyses WHERE id = ?', analysis_id),
        scores: evaluations(analysis_id), feedback: feedback(analysis_id),
        corrections: all('SELECT item_id, dim, old_score, new_score, reason, who, created_at FROM corrections WHERE analysis_id = ? ORDER BY id', analysis_id),
      },
    })),
  }
}
