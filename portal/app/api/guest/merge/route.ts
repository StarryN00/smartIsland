import { mergeLegacy, PlayError } from '@island/platform/play'
import { playRoute } from '@/lib/play-api'
import { buddyOf } from '@/lib/save'

/** 把这台设备上的游客存档并入当前孩子。replace 会换掉孩子现有的进度，要先解锁家长区 */
export const POST = playRoute((kid, b, _p, s) => {
  const replace = b.replace === true
  if (replace && !s.parent) throw new PlayError(403, '请先输入家长密码')
  return mergeLegacy(kid.id, b.legacy, buddyOf, replace)
})
