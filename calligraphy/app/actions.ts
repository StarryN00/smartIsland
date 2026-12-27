'use server'
import { redirect } from 'next/navigation'
import { requireAssignment, requireChild, requireKid, requireParent } from '@/lib/auth'
import { child, currentAssignment, parentReview, replaceAssignment, saveProfile } from '@/lib/repo'

// 身份检查会用抛错的方式跳转，所以都放在 try 外面
export type FormState = { error?: string }
const message = (e: unknown) => ({ error: e instanceof Error ? e.message : '出错了，请再试一次' })

/** 第一次来，建书法档案。已经建过的只能去家长设置里改 */
export async function setup(_: FormState, f: FormData): Promise<FormState> {
  const { kid } = await requireKid()
  if (!child(kid.id)) try { saveProfile(kid.id, Object.fromEntries(f)) } catch (e) { return message(e) }
  redirect('/')
}
export async function saveSettings(_: FormState, f: FormData): Promise<FormState> {
  await requireParent('/settings')
  const c = await requireChild()
  try { saveProfile(c.id, Object.fromEntries(f)) } catch (e) { return message(e) }
  redirect('/')
}
export async function begin(_: FormState, f: FormData): Promise<FormState> {
  const c = await requireChild()
  let id: number
  try { id = currentAssignment(c.id, String(f.get('wanted') ?? '')) } catch (e) { return message(e) }
  redirect(`/a/${id}`)
}
export async function swap(id: number) { redirect(`/a/${replaceAssignment((await requireAssignment(id)).id)}`) }
export async function review(id: number, _: FormState, f: FormData): Promise<FormState> {
  const a = await requireAssignment(id)
  await requireParent(`/a/${a.id}/review`)
  try {
    const scores = [...f].filter(([k]) => k.startsWith('s:')).map(([k, v]) => {
      const [, item, dim] = k.split(':')
      return { item_id: item === 'page' ? null : Number(item), dim, score: Number(v) }
    })
    parentReview(a.id, scores, String(f.get('reason') ?? ''), String(f.get('who') ?? ''))
  } catch (e) { return message(e) }
  redirect(`/a/${a.id}/result`)
}
