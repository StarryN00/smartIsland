import { GUEST_COOKIE, readTrial, type Trial } from '@island/platform/guest'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export const guestTrial = async () => readTrial((await cookies()).get(GUEST_COOKIE)?.value)
export const trialOver = '/welcome?trial=over'

/** 游客页面用：没开始试玩的去欢迎页，到期的提示注册 */
export async function requireTrial(): Promise<Trial> {
  const t = await guestTrial()
  if (!t) redirect('/welcome')
  if (t.expired) redirect(trialOver)
  return t
}
