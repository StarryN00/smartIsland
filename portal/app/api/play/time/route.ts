import { addTime } from '@island/platform/play'
import { playRoute } from '@/lib/play-api'

export const POST = playRoute((kid, b, p) => { addTime(kid.id, p.id, b.day, b.seconds); return { ok: true } })
