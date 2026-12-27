import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { aiStatus, ask, type Answer, BadReply, explain, type Part, type Reply } from './ai'
import { dimsOf, getChar } from './chars'
import { all, one, run } from './db'
import { DIM, type DimId } from './dims'
import { CELL, cropBox, photoPath, readPhoto } from './files'
import { aiToday, type Assignment, assignment, crops, type Evaluation, type Feedback, type Item, items, latestAnalysis, photos, saveResult, wordOf } from './repo'
import { modelSvg } from './sheet'

/** 专项题和控笔热身只看要练的那一项，其他题看字里有的全部维度 */
export const itemDims = (i: Item): DimId[] =>
  (i.kind === 'drill' || i.kind === 'warmup') && i.dim ? [i.dim] : dimsOf(getChar(i.char)!)

function systemPrompt(grade: number, kidId: number): string {
  // 自己家最近改过的分数（不能带上别人家的），带给模型参考，让评分尺度慢慢贴近家长
  const log = all<{ char: string | null; dim: DimId; old_score: number; new_score: number; reason: string }>(
    `SELECT i.char, c.dim, c.old_score, c.new_score, c.reason FROM corrections c JOIN analyses n ON n.id = c.analysis_id JOIN assignments a ON a.id = n.assignment_id JOIN kids k ON k.id = a.kid_id
    LEFT JOIN items i ON i.id = c.item_id WHERE k.deleted_at IS NULL AND k.account_id = (SELECT account_id FROM kids WHERE id = ?) ORDER BY c.id DESC LIMIT 12`, kidId)
  const rules = Object.values(DIM).map(d => `- ${d.id}（${d.name}）：${d.rule}`).join('\n')
  return `你是一位有经验、对孩子很温和的小学硬笔书法老师，正在批改一位小学${grade}年级孩子的练字作业。

评分维度：
${rules}

打分：5 很好，4 不错、有小瑕疵，3 看得出问题，2 问题明显，1 需要重点练。以${grade}年级孩子应有的水平为标准，不要拿字帖的水平要求。同一个字写了多遍时，按整体表现打分。
控笔线条是一格画四条的热身练习，看线条稳不稳、空得匀不匀，不按汉字笔画要求。
只根据图片里真实看到的笔迹打分。照片里没有、没写或看不清的字，seen 填 false，scores 给空数组，不要猜。
每题只对列出的维度打分，每个维度一个分数。

文字是直接给孩子看的：用短句，说具体的笔画或部位，不用专业术语。praise 要具体（例如「撇写得很舒展」），problem 只说最主要的一个问题，tip 告诉孩子下次怎么做。不要批评孩子本人。${log.length ? `

家长以前改过你的分数，请参考这个尺度：
${log.map(c => `- ${c.char ? `「${c.char}」` : '整页'}的${DIM[c.dim].name}：你给 ${c.old_score}，家长改为 ${c.new_score}，因为：${c.reason.replace(/\s+/g, ' ')}`).join('\n')}` : ''}`
}

const jpeg = (b: Buffer) => sharp(b).jpeg({ quality: 88 }).toBuffer()
/** 看自备本子时要避开的几种干扰，都来自真实作业照片 */
const NOTEBOOK = `看照片时注意：
- 照片可能是横着或倒着拍的，先认清字的方向。
- 可能拍到旁边一页或以前的作业，只批改本次列出的题。
- 红笔的字是家长写的范字，红色的勾、圈、分数是批注，都不是孩子写的，不要评分。
- 橡皮擦过留下的浅印、背面透过来的字，不算孩子写的，也不用来评笔画；擦得很脏才影响卷面整洁。
- 一行通常是：范字、孩子写几遍、词语范字、孩子写词语。`
interface Page { file: string; scale: number }

async function buildParts(a: Assignment): Promise<{ parts: Part[]; pages: Page[]; asked: Item[]; cells: Map<number, number> }> {
  const its = items(a.id), cropped = crops(a.id)
  const loose = photos(a.id).filter(p => p.page === null)
  const cells = new Map<number, number>()
  const line = (i: Item) => `第 ${i.idx + 1} 题「${i.char}」${i.word ? `，最后还写了词语「${wordOf(i)!.w}」，词里的「${i.char}」也一起看` : ''}${i.kind === 'warmup' ? '，控笔线条' : ''}${i.stroke !== null ? `，只练其中的「${DIM[i.dim!].name}」（范字里深色的那一笔）` : ''}，评：${itemDims(i).join(', ')}`
  const parts: Part[] = [], pages: Page[] = []
  // 重新批改时，自备本子上次切出来的图不能当成字帖格子用，所以只有字帖页才走切格
  const sheetPages = photos(a.id).some(p => p.page !== null)
  const onSheet = its.filter(i => sheetPages && cropped.has(i.id))
  for (const i of onSheet) {
    const model = await sharp(Buffer.from(modelSvg(i.char, i.stroke, a.grid, 200))).png().toBuffer()
    const mine = await readPhoto(cropped.get(i.id)!)
    const w = (await sharp(mine).metadata()).width
    cells.set(i.id, Math.round(w / CELL))
    const strip = await sharp({ create: { width: w + 220, height: 200, channels: 3, background: '#fff' } })
      .composite([{ input: model, left: 0, top: 0 }, { input: mine, left: 220, top: 0 }]).png().toBuffer()
    parts.push({ text: `${line(i)}。最左边是范字，右边是孩子写的：` }, { image: await jpeg(strip) })
  }
  const rest = its.filter(i => !onSheet.includes(i))
  if (loose.length && rest.length) {
    const cols = Math.min(6, rest.length), rows = Math.ceil(rest.length / cols)
    const sheet = await sharp({ create: { width: cols * 160, height: rows * 160, channels: 3, background: '#fff' } })
      .composite(await Promise.all(rest.map(async (i, k) => ({
        input: await sharp(Buffer.from(modelSvg(i.char, i.stroke, a.grid, 150))).png().toBuffer(),
        left: (k % cols) * 160, top: Math.floor(k / cols) * 160,
      })))).png().toBuffer()
    parts.push({ text: `${NOTEBOOK}\n\n下面这些字写在孩子自己的本子上：\n${rest.map(line).join('\n')}\n范字（按上面的顺序排列）：` }, { image: await jpeg(sheet) })
    for (const p of loose) {
      const src = await readFile(photoPath(p.file)), { width: w, height: h } = await sharp(src).metadata()
      const scale = Math.min(1, 2000 / Math.max(w, h), Math.sqrt(3.4e6 / (w * h)))
      const nw = Math.round(w * scale), nh = Math.round(h * scale)
      pages.push({ file: p.file, scale })
      parts.push({ text: `第 ${pages.length} 张照片，${nw}×${nh} 像素：` }, { image: await sharp(src).resize(nw, nh).jpeg({ quality: 88 }).toBuffer() })
    }
  }
  const asked = loose.length ? its : onSheet
  parts.push({ text: `请批改以上 ${asked.length} 题，items 里每题一条，no 填题号。再看整体给出 consistency（大小一致）和 neat（卷面整洁）。` })
  return { parts, pages, asked, cells }
}

const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5

/** 检查回复并换成可以入库的样子。漏题、分数越界都算不合格，会触发重试 */
export function toResult(reply: Reply, asked: Item[], cells: Map<number, number>): { scores: Evaluation[]; feedback: Feedback[] } {
  const scores: Evaluation[] = [], feedback: Feedback[] = []
  for (const i of asked) {
    const r = reply.items.find(x => x.no === i.idx + 1)
    if (!r) throw new BadReply(`漏批了第 ${i.idx + 1} 题`)
    if (!r.seen) continue
    for (const dim of itemDims(i)) {
      const s = r.scores.find(x => x.dim === dim)
      if (!s) continue
      if (!ok(s.score)) throw new BadReply('分数不在 1 到 5 之间')
      scores.push({ item_id: i.id, dim, score: s.score })
    }
    feedback.push({ item_id: i.id, praise: r.praise, problem: r.problem, tip: r.tip,
      // 只有字帖切出来的格子能数清第几格；超出范围就当没说
      best: r.best && Number.isInteger(r.best) && r.best >= 1 && r.best <= (cells.get(i.id) ?? 0) ? r.best : null })
  }
  if (!scores.length) throw new BadReply('照片里没有看清要练的字')
  if (!ok(reply.consistency) || !ok(reply.neat)) throw new BadReply('分数不在 1 到 5 之间')
  scores.push({ item_id: null, dim: 'consistency', score: reply.consistency }, { item_id: null, dim: 'neat', score: reply.neat })
  return { scores, feedback }
}

/** 每个孩子每天最多用几次 AI 批改 */
const dailyLimit = () => { const n = Number(process.env.AI_DAILY_LIMIT || 5); return Number.isFinite(n) ? n : 5 }

/** 开始批改，立即返回；页面轮询结果 */
export function startAnalysis(assignmentId: number, caller: typeof ask = ask): Promise<void> {
  const a = assignment(assignmentId)
  if (!a) throw new Error('没有找到这份作业')
  if (!photos(assignmentId).length) throw new Error('先上传作业照片')
  if (!aiStatus().ready && caller === ask) throw new Error('还没有设置 AI，请让家长来批改')
  if (latestAnalysis(assignmentId)?.status === 'running') return Promise.resolve()
  if (aiToday(a.kid_id) >= dailyLimit()) throw new Error('今天的 AI 批改次数用完了，请家长来批改，或者明天再交')
  const id = run(`INSERT INTO analyses (assignment_id, status, source, model) VALUES (?, 'running', 'ai', ?)`, assignmentId, aiStatus().model)
  return work(a, id, caller).catch(e => {
    console.error('批改失败', e)
    run(`UPDATE analyses SET status = 'failed', error = ? WHERE id = ?`, explain(e), id)
  })
}

async function work(a: Assignment, analysisId: number, caller: typeof ask) {
  const { parts, pages, asked, cells } = await buildParts(a)
  const system = systemPrompt(a.grade, a.kid_id)
  let answer: Answer | undefined, result: ReturnType<typeof toResult> | undefined
  // 格式不合格时自动重试一次；网络和限流由 SDK 自己重试
  for (let n = 0; ; n++) {
    try {
      answer = await caller(system, parts)
      result = toResult(answer.reply, asked, cells)
      break
    } catch (e) {
      if (n >= 1 || !(e instanceof BadReply || e instanceof SyntaxError)) throw e
    }
  }
  // 千问等模型的坐标不是像素，切出来会偏，所以只对 Claude 用位置信息
  if (aiStatus().provider !== 'openai') for (const r of answer.reply.items) {
    const item = asked.find(i => i.idx + 1 === r.no), page = pages[(r.photo ?? 0) - 1]
    if (item && page && r.seen && r.box?.length === 4) await cropBox(a, item.id, page.file, page.scale, r.box).catch(() => {})
  }
  // 批改期间作业可能已被删掉
  if (!one('SELECT id FROM analyses WHERE id = ?', analysisId)) return
  saveResult(a.id, analysisId, {
    source: 'ai', model: answer.model, praise: answer.reply.praise, raw: JSON.stringify(answer.reply),
    tokensIn: answer.tokensIn, tokensOut: answer.tokensOut, ...result,
  })
}
