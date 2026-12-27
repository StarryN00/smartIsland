'use server'
import { PlayError, patchSettings, setBuddy } from '@island/platform/play'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { buddies } from '@/lib/buddies'

async function kidId() { return (await getSession())?.kid?.id ?? redirect('/') }
export async function pickBuddy(id: string) {
  const kid = await kidId(), b = buddies.list.find(x => x.id === id)
  if (b) try { setBuddy(kid, b) } catch (e) { if (!(e instanceof PlayError)) throw e }
  revalidatePath('/', 'layout')
}
/** 声音开关和数独共用，存在数独的存档里 */
export async function setVoice(on: boolean) {
  patchSettings(await kidId(), 'sudoku', { voice: on === true, sound: on === true })
  revalidatePath('/', 'layout')
}
