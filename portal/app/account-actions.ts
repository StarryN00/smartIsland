'use server'
import * as A from '@island/platform/auth'
import { redirect } from 'next/navigation'
import { endSession, ip, requireAccount, requireParent, startSession, token } from '@/lib/auth'

export type FormState = { error?: string; ok?: string }
const str = (f: FormData, k: string) => String(f.get(k) ?? '')

export async function register(_: FormState, f: FormData): Promise<FormState> {
  try {
    await startSession(await A.register({ login: str(f, 'login'), password: str(f, 'password'), invite: str(f, 'invite'), consent: f.get('consent') === 'on' }, await ip()))
  } catch (e) { return { error: A.messageOf(e) } }
  redirect('/')
}
export async function login(_: FormState, f: FormData): Promise<FormState> {
  try { await startSession(await A.login({ login: str(f, 'login'), password: str(f, 'password') }, await ip())) } catch (e) { return { error: A.messageOf(e) } }
  redirect('/')
}
export async function logout() {
  const t = await token()
  if (t) A.logout(t)
  await endSession()
  redirect('/welcome')
}
export async function choose(kidId: number) {
  await requireAccount()
  A.selectKid((await token())!, kidId)
  redirect('/')
}
export async function unlock(_: FormState, f: FormData): Promise<FormState> {
  await requireAccount()
  try { await A.unlockParent((await token())!, str(f, 'password'), await ip()) } catch (e) { return { error: A.messageOf(e) } }
  return { ok: 'yes' }
}
export async function lock() {
  await requireAccount()
  A.lockParent((await token())!)
  redirect('/')
}
/** id 为空是新加一个孩子 */
export async function saveKid(id: number | null, _: FormState, f: FormData): Promise<FormState> {
  const s = await requireParent()
  try {
    if (id === null) A.addKid(s.account.id, Object.fromEntries(f)); else A.updateKid(s.account.id, id, Object.fromEntries(f))
  } catch (e) { return { error: A.messageOf(e) } }
  redirect('/parent')
}
export async function removeKid(id: number): Promise<FormState> {
  const s = await requireParent()
  try { A.deleteKid(s.account.id, id) } catch (e) { return { error: A.messageOf(e) } }
  redirect('/parent')
}
export async function restoreKid(id: number): Promise<FormState> {
  const s = await requireParent()
  try { A.restoreKid(s.account.id, id) } catch (e) { return { error: A.messageOf(e) } }
  redirect('/parent')
}
export async function deleteAccount(_: FormState, f: FormData): Promise<FormState> {
  await requireParent()
  try { await A.deleteAccount((await token())!, str(f, 'password'), await ip()) } catch (e) { return { error: A.messageOf(e) } }
  await endSession()
  redirect('/welcome?deleted=1')
}
export async function changePassword(_: FormState, f: FormData): Promise<FormState> {
  await requireParent()
  try { await A.changePassword((await token())!, str(f, 'old'), str(f, 'password'), await ip()) } catch (e) { return { error: A.messageOf(e) } }
  return { ok: '密码改好了，其他设备需要重新登录。' }
}
