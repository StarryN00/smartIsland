// 本机存档的读法。结构和数独单机版的 core/store.js 一致，两边读写同一份
import { buddies } from './buddies'

export const SAVE_KEY = 'smart-island:v1'
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

export interface Save { points: number; buddy: string; voice: boolean; sudokuLevels: number; sudokuDaily: boolean }

const parse = (text: string | null): Obj => {
  try { const v: unknown = JSON.parse(text ?? ''); return isObj(v) && Number.isFinite(v.points) ? v : {} } catch { return {} }
}
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function readSave(text: string | null, today = dayKey()): Save {
  const s = parse(text), sudoku = isObj(s.games) && isObj(s.games.sudoku) ? s.games.sudoku : {}
  const daily = isObj(sudoku.daily) ? sudoku.daily[today] : null
  return {
    points: Math.max(0, Math.floor(Number(s.points ?? 0))),
    buddy: buddies.list.some(b => b.id === s.buddy) ? String(s.buddy) : buddies.fromLegacyIndex(s.pet),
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
