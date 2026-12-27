import { PlayError, setBuddy } from '@island/platform/play'
import { buddies } from '@/lib/buddies'
import { playRoute } from '@/lib/play-api'

export const POST = playRoute((kid, b) => {
  const pick = buddies.list.find(x => x.id === b.buddy)
  if (!pick) throw new PlayError(400, '没有这位伙伴')
  setBuddy(kid.id, pick)
  return { buddy: pick.id }
})
