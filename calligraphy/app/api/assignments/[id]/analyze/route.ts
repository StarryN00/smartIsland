import { NextResponse } from 'next/server'
import { startAnalysis } from '@/lib/analyze'
import { fail, sameSite } from '@/lib/http'
import { latestAnalysis } from '@/lib/repo'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, { params }: Ctx) {
  const bad = sameSite(req)
  if (bad) return bad
  try {
    void startAnalysis(Number((await params).id)) // 在后台批改，页面用 GET 查进度
    return NextResponse.json({ status: 'running' })
  } catch (e) { return fail(e) }
}

export async function GET(_: Request, { params }: Ctx) {
  const n = latestAnalysis(Number((await params).id))
  return NextResponse.json({ status: n?.status ?? 'none', error: n?.error ?? null })
}
