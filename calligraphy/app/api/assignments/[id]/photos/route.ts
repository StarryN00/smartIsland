import { NextResponse } from 'next/server'
import { savePhoto } from '@/lib/files'
import { apiAssignment, fail, sameSite } from '@/lib/http'
import { latestAnalysis } from '@/lib/repo'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const foreign = sameSite(req)
  if (foreign) return foreign
  const { a, bad } = await apiAssignment(ctx)
  if (bad) return bad
  if (a.status === 'done' || latestAnalysis(a.id)?.status === 'running') return fail(new Error('这份作业已经交过了'), 409)
  try {
    const file = (await req.formData()).get('file')
    if (!(file instanceof File) || !file.size) throw new Error('没有收到照片')
    if (file.size > 25 * 1024 * 1024) throw new Error('照片太大了，请小于 25MB')
    return NextResponse.json(await savePhoto(a, Buffer.from(await file.arrayBuffer())))
  } catch (e) { return fail(e) }
}
