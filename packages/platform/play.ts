// 积分、存档、时长、游客进度并入。kidId 一律来自登录会话，不能用请求里带来的
import { createHash } from 'node:crypto'
import { all, one, run, tx } from './db.ts'
import type { Project } from './registry.ts'

export const MAX_PROGRESS = 256 * 1024
const MERGE_POINTS = 20_000, DAY = 86_400_000
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const int = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
const iso = (t = Date.now()) => new Date(t).toISOString()

/** 接口可以直接把 status 和 message 回给浏览器 */
export class PlayError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
/** 日期由浏览器给出：格式要对，离现在不超过一个月（断网时攒下的会晚到） */
function goodDay(v: unknown): string {
  const t = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(v) : NaN
  if (!(t > Date.now() - 31 * DAY && t < Date.now() + 2 * DAY)) throw new PlayError(400, '日期不正确')
  return v as string
}
const addStats = (kidId: number, day: string, project: string, points: number, seconds: number) =>
  run(`INSERT INTO daily_stats (kid_id, day, project, points, seconds) VALUES (?,?,?,?,?)
    ON CONFLICT (kid_id, day, project) DO UPDATE SET points = points + excluded.points, seconds = seconds + excluded.seconds`, kidId, day, project, points, seconds)
const pointsOf = (kidId: number) => one<{ points: number }>('SELECT points FROM kids WHERE id = ?', kidId)!.points
/** 记一笔。要在事务里调用 */
function credit(kidId: number, project: string, amount: number, reason: string, key: string) {
  run('INSERT INTO point_events (kid_id, project, amount, reason, idem_key, created_at) VALUES (?,?,?,?,?,?)', kidId, project, amount, reason, key, iso())
  run('UPDATE kids SET points = points + ? WHERE id = ?', amount, kidId)
}

/** 加分，返回总积分。同一个 key 只算一次 */
export function awardPoints(kidId: number, p: Pick<Project, 'id' | 'points'>, e: { amount: unknown; reason: unknown; key: unknown; day: unknown }): number {
  const day = goodDay(e.day), { amount } = e
  if (typeof e.key !== 'string' || !/^[\w-]{8,64}$/.test(e.key)) throw new PlayError(400, '缺少编号')
  if (typeof e.reason !== 'string' || !e.reason || e.reason.length > 40) throw new PlayError(400, '缺少原因')
  if (!int(amount, 1, p.points.perEvent)) throw new PlayError(422, '一次加的分数不正确')
  const { key, reason } = e
  return tx(() => {
    if (one('SELECT 1 FROM point_events WHERE kid_id = ? AND idem_key = ?', kidId, key)) return pointsOf(kidId)
    if (one<{ n: number }>('SELECT COUNT(*) n FROM point_events WHERE kid_id = ? AND created_at > ?', kidId, iso(Date.now() - 60_000))!.n >= 60) throw new PlayError(429, '加分太快了')
    // 上限按服务器收到的时间算，不信浏览器给的日期
    const got = one<{ n: number }>('SELECT COALESCE(SUM(amount), 0) n FROM point_events WHERE kid_id = ? AND project = ? AND created_at > ?', kidId, p.id, iso(Date.now() - DAY))!.n
    if (got + (amount as number) > p.points.perDay) throw new PlayError(422, '今天的积分已经到上限了')
    credit(kidId, p.id, amount as number, reason, key)
    addStats(kidId, day, p.id, amount as number, 0)
    return pointsOf(kidId)
  })
}
export function addTime(kidId: number, project: string, day: unknown, seconds: unknown) {
  if (!int(seconds, 1, 300)) throw new PlayError(422, '时长不正确')
  addStats(kidId, goodDay(day), project, 0, seconds as number)
}

export interface Progress { rev: number; data: Obj }
export function progressOf(kidId: number, project: string): Progress | null {
  const r = one<{ rev: number; data: string }>('SELECT rev, data FROM progress WHERE kid_id = ? AND project = ?', kidId, project)
  return r ? { rev: r.rev, data: JSON.parse(r.data) as Obj } : null
}
const store = (kidId: number, project: string, data: string) =>
  run(`INSERT INTO progress (kid_id, project, data, rev, updated_at) VALUES (?,?,?,1,?)
    ON CONFLICT (kid_id, project) DO UPDATE SET data = excluded.data, rev = rev + 1, updated_at = excluded.updated_at`, kidId, project, data, iso())
const pack = (data: unknown) => {
  if (!isObj(data)) throw new PlayError(400, '存档格式不正确')
  const text = JSON.stringify(data)
  if (Buffer.byteLength(text) > MAX_PROGRESS) throw new PlayError(413, '存档太大了')
  return text
}
/** 写存档，返回新的 rev。rev 是打开时的版本（没有存档时是 0），对不上说明别的设备改过，返回 null */
export function saveProgress(kidId: number, project: string, rev: unknown, data: unknown): number | null {
  const text = pack(data)
  return tx(() => {
    const now = one<{ rev: number }>('SELECT rev FROM progress WHERE kid_id = ? AND project = ?', kidId, project)?.rev ?? 0
    if (now !== rev) return null
    store(kidId, project, text)
    return now + 1
  })
}
/** 只改存档里的设置，例如在首页关声音 */
export function patchSettings(kidId: number, project: string, settings: Obj) {
  tx(() => {
    const now = progressOf(kidId, project)?.data ?? {}
    store(kidId, project, pack({ ...now, settings: { ...(isObj(now.settings) ? now.settings : {}), ...settings } }))
  })
}
/** 选伙伴。need 是这个伙伴的分数线 */
export function setBuddy(kidId: number, buddy: { id: string; need: number }) {
  if (!Number(one<{ n: number }>('SELECT COUNT(*) n FROM kids WHERE id = ? AND points >= ?', kidId, buddy.need)!.n)) throw new PlayError(422, '还没认识这位伙伴')
  run('UPDATE kids SET buddy = ? WHERE id = ?', buddy.id, kidId)
}

/** 这个孩子还没在账户里玩过，可以放心并入 */
export function untouched(kidId: number): boolean {
  const game = progressOf(kidId, 'sudoku')?.data.game
  return pointsOf(kidId) === 0 && !(isObj(game) && isObj(game.levels) && Object.keys(game.levels).length)
}
/**
 * 把浏览器里的 smart-island:v1 存档并入孩子。孩子已经玩过时不动，除非 replace（家长确认过）。
 * 积分只增不减：本机的更高时补上差额
 */
export function mergeLegacy(kidId: number, legacy: unknown, pickBuddy: (save: Obj, points: number) => string, replace = false): { merged: boolean; points: number } {
  if (!isObj(legacy) || !Number.isFinite(legacy.points) || !isObj(legacy.games)) throw new PlayError(400, '存档格式不正确')
  const game = isObj(legacy.games.sudoku) ? legacy.games.sudoku : {}
  const text = pack({ game, settings: isObj(legacy.settings) ? legacy.settings : {} })
  const points = Math.min(MERGE_POINTS, Math.max(0, Math.floor(legacy.points as number)))
  const days = Object.entries(isObj(legacy.days) ? legacy.days : {}).filter(([d, v]) => /^20\d\d-\d\d-\d\d$/.test(d) && isObj(v)).slice(-400) as [string, Obj][]
  const key = `merge-${createHash('sha256').update(JSON.stringify(legacy)).digest('hex').slice(0, 32)}`
  return tx(() => {
    const now = pointsOf(kidId), done = { merged: false, points: now }
    if (one('SELECT 1 FROM point_events WHERE kid_id = ? AND idem_key = ?', kidId, key)) return done // 同一份存档只并入一次
    if (!untouched(kidId)) {
      if (!replace) return done
      // 被换下来的存档留一份，万一弄错了还能找回
      const old = progressOf(kidId, 'sudoku')
      if (old) store(kidId, 'sudoku:replaced', JSON.stringify(old.data))
    }
    store(kidId, 'sudoku', text)
    if (points > now) credit(kidId, 'portal', points - now, '游客进度并入', key)
    run('UPDATE kids SET buddy = ? WHERE id = ?', pickBuddy(legacy, Math.max(now, points)), kidId)
    const n = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0))
    // 同一天两边都有时取大的，重复并入也不会翻倍
    for (const [d, v] of days) run(`INSERT INTO daily_stats (kid_id, day, project, points, seconds) VALUES (?,?,'sudoku',?,?)
      ON CONFLICT (kid_id, day, project) DO UPDATE SET points = MAX(points, excluded.points), seconds = MAX(seconds, excluded.seconds)`, kidId, d, n(v.points, 100_000), n(v.seconds, 86_400))
    return { merged: true, points: Math.max(now, points) }
  })
}

export interface DayStat { day: string; project: string; points: number; seconds: number }
export const statsSince = (kidId: number, day: string) =>
  all<DayStat>('SELECT day, project, points, seconds FROM daily_stats WHERE kid_id = ? AND day >= ? ORDER BY day', kidId, day)
