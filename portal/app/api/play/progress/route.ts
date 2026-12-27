import { progressOf, saveProgress } from '@island/platform/play'
import { json, playRoute } from '@/lib/play-api'

/** 存档。版本对不上返回 409 和服务器上的版本 */
export const PUT = playRoute((kid, b, p) => {
  const rev = saveProgress(kid.id, p.id, b.rev, b.data)
  return rev === null ? json({ reason: 'rev', ...progressOf(kid.id, p.id) }, 409) : { rev }
})
