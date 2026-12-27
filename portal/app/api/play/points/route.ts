import { awardPoints } from '@island/platform/play'
import { playRoute } from '@/lib/play-api'

export const POST = playRoute((kid, b, p) => ({ points: awardPoints(kid.id, p, { amount: b.amount, reason: b.reason, key: b.key, day: b.day }) }))
