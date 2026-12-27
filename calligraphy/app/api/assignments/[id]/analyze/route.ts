import { NextResponse } from 'next/server'
import { startAnalysis } from '@/lib/analyze'
import { apiAssignment, fail, sameSite } from '@/lib/http'
import { latestAnalysis } from '@/lib/repo'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  const foreign = sameSite(req)
  if (foreign) return foreign
  const { a, bad } = await apiAssignment(ctx)
  if (bad) return bad
  try {
    void startAnalysis(a.id) // 在后台批改，页面用 GET 查进度
    return NextResponse.json({ status: 'running' })
  } catch (e) { return fail(e) }
}

export async function GET(_: Request, ctx: Ctx) {
  const { a, bad } = await apiAssignment(ctx)
  if (bad) return bad
  const n = latestAnalysis(a.id)
  return NextResponse.json({ status: n?.status ?? 'none', error: n?.error ?? null })
}
