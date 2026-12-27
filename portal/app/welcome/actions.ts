'use server'
import { GUEST_COOKIE, startTrial } from '@island/platform/guest'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { secureCookie } from '@/lib/auth'
import { guestTrial } from '@/lib/guest'

/** 先玩玩看：第一次点才开始计时，已经开始过的不重新算 */
export async function begin() {
  if (!await guestTrial()) (await cookies()).set(GUEST_COOKIE, startTrial(), {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 365 * 86_400, secure: secureCookie(),
  })
  redirect('/')
}
