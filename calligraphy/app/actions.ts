'use server'
import { redirect } from 'next/navigation'
import { createChild, currentAssignment, parentReview, replaceAssignment, updateChild } from '@/lib/repo'

export type FormState = { error?: string }
const message = (e: unknown) => ({ error: e instanceof Error ? e.message : '出错了，请再试一次' })

export async function addChild(_: FormState, f: FormData): Promise<FormState> {
  let id: number
  try { id = createChild(Object.fromEntries(f)) } catch (e) { return message(e) }
  redirect(`/c/${id}`)
}
export async function saveChild(id: number, _: FormState, f: FormData): Promise<FormState> {
  try { updateChild(id, Object.fromEntries(f)) } catch (e) { return message(e) }
  redirect(`/c/${id}`)
}
export async function begin(childId: number, _: FormState, f: FormData): Promise<FormState> {
  let id: number
  try { id = currentAssignment(childId, String(f.get('wanted') ?? '')) } catch (e) { return message(e) }
  redirect(`/a/${id}`)
}
export async function swap(id: number) { redirect(`/a/${replaceAssignment(id)}`) }
export async function review(id: number, _: FormState, f: FormData): Promise<FormState> {
  try {
    const scores = [...f].filter(([k]) => k.startsWith('s:')).map(([k, v]) => {
      const [, item, dim] = k.split(':')
      return { item_id: item === 'page' ? null : Number(item), dim, score: Number(v) }
    })
    parentReview(id, scores, String(f.get('reason') ?? ''), String(f.get('who') ?? ''))
  } catch (e) { return message(e) }
  redirect(`/a/${id}/result`)
}
