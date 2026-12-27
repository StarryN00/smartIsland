// 游客试玩：开始时间存在签过名的 Cookie 里，服务器不留任何游客数据
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { storageDir } from './db.ts'

export const TRIAL_DAYS = 3
export const GUEST_COOKIE = 'island_guest'
const DAY = 86_400_000

let cached: string | undefined
/** 签名密钥：优先用环境变量，没设就在数据目录里生成一个并一直用下去 */
function secret(): string {
  if (process.env.GUEST_SECRET) return process.env.GUEST_SECRET
  if (cached) return cached
  const file = join(storageDir(), 'guest-secret')
  mkdirSync(storageDir(), { recursive: true })
  // wx：文件已存在就不写，多个进程同时启动也只会留下一个
  try { writeFileSync(file, randomBytes(32).toString('base64url'), { flag: 'wx', mode: 0o600 }) }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e }
  const s = readFileSync(file, 'utf8')
  if (s.length < 32) throw new Error(`游客密钥文件不完整，请删除后重启：${file}`)
  return cached = s
}
const sign = (start: string) => createHmac('sha256', secret()).update(`guest:${start}`).digest('base64url')

/** 开始试玩时写进 Cookie 的内容 */
export const startTrial = (now = Date.now()) => `${now}.${sign(String(now))}`

export interface Trial { startedAt: Date; endsAt: Date; daysLeft: number; expired: boolean }
/** 读 Cookie。没有、被改过、时间不合理，都返回 null（当作没开始过） */
export function readTrial(cookie: string | undefined, now = Date.now()): Trial | null {
  const [start, mac, extra] = (cookie ?? '').split('.')
  if (!/^\d{13}$/.test(start) || !mac || extra !== undefined) return null
  const a = Buffer.from(mac), b = Buffer.from(sign(start))
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  const end = Number(start) + TRIAL_DAYS * DAY
  return { startedAt: new Date(Number(start)), endsAt: new Date(end), daysLeft: Math.max(0, Math.ceil((end - now) / DAY)), expired: now >= end }
}
