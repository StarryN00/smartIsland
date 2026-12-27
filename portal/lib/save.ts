// 存档的读法。游客读浏览器里的；登录后服务器用 accountSave() 拼成同样的格式。结构和数独单机版的 core/store.js 一致，两边读写同一份
import { buddies } from './buddies'

export const SAVE_KEY = 'smart-island:v1'
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

export interface Save { points: number; buddy: string; voice: boolean; sudokuLevels: number; sudokuDaily: boolean }

const parse = (text: string | null): Obj => {
  try { const v: unknown = JSON.parse(text ?? ''); return isObj(v) && Number.isFinite(v.points) ? v : {} } catch { return {} }
}
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** 存档里选的伙伴（旧存档只有序号）。积分还不够的，退回已经认识的最高一位 */
export function buddyOf(s: Obj, points = Infinity): string {
  const id = buddies.list.some(b => b.id === s.buddy) ? String(s.buddy) : buddies.fromLegacyIndex(s.pet)
  return buddies.get(id).need <= points ? id : buddies.unlocked(points).at(-1)!.id
}
/** 登录后的存档，只带首页用得到的部分 */
export function accountSave(kid: { points: number; buddy: string }, progress: Obj | null): string {
  const game = isObj(progress?.game) ? progress.game : {}
  return JSON.stringify({ points: kid.points, buddy: kid.buddy, settings: progress?.settings ?? {}, games: { sudoku: { levels: game.levels, daily: game.daily } } })
}
export function readSave(text: string | null, today = dayKey()): Save {
  const s = parse(text), sudoku = isObj(s.games) && isObj(s.games.sudoku) ? s.games.sudoku : {}
  const daily = isObj(sudoku.daily) ? sudoku.daily[today] : null
  return {
    points: Math.max(0, Math.floor(Number(s.points ?? 0))),
    buddy: buddyOf(s),
    voice: !(isObj(s.settings) && s.settings.voice === false),
    sudokuLevels: isObj(sudoku.levels) ? Object.keys(sudoku.levels).length : 0,
    sudokuDaily: isObj(daily) && !!daily.done,
  }
}
/** 只改伙伴或声音，存档里的其他内容原样保留 */
export function patchSave(text: string | null, p: { buddy?: string; voice?: boolean }): string {
  const s = parse(text)
  return JSON.stringify({
    points: 0, ...s, ...(p.buddy === undefined ? {} : { buddy: p.buddy }),
    ...(p.voice === undefined ? {} : { settings: { ...(isObj(s.settings) ? s.settings : {}), voice: p.voice, sound: p.voice } }),
  })
}
