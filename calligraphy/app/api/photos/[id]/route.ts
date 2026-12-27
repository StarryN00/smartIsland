import { rm } from 'node:fs/promises'
import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { one, run } from '@/lib/db'
import { photoPath } from '@/lib/files'
import { fail, sameSite } from '@/lib/http'
import { assignment, latestAnalysis, myPhoto } from '@/lib/repo'

/** 删掉一张还没批改的照片，方便重拍 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const bad = sameSite(req)
  if (bad) return bad
  const s = await getSession()
  if (!s) return fail(new Error('登录已经失效，请重新登录'), 401)
  const p = myPhoto(s.account.id, Number((await params).id))
  if (!p) return fail(new Error('没有这张照片'), 404)
  if (assignment(p.assignment_id)!.status === 'done' || latestAnalysis(p.assignment_id)?.status === 'running') return fail(new Error('批改过的照片不能删'), 409)
  run('DELETE FROM photos WHERE id = ?', p.id)
  // 切出来的字可能来自这张照片，全部清掉；没有字帖照片时不会用到它们
  if (!one('SELECT id FROM photos WHERE assignment_id = ? AND page IS NOT NULL', p.assignment_id)) run('DELETE FROM crops WHERE assignment_id = ?', p.assignment_id)
  await rm(photoPath(p.file), { force: true })
  return NextResponse.json({ ok: true })
}
