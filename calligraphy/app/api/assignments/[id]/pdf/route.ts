import { fail } from '@/lib/http'
import { assignment, sheetInput } from '@/lib/repo'
import { sheetPdf } from '@/lib/sheet'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = assignment(Number((await params).id))
  if (!a) return fail(new Error('没有找到这份作业'), 404)
  return new Response(Buffer.from(await sheetPdf(sheetInput(a))), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="lianzi-${a.seq}.pdf"`, 'cache-control': 'no-store' },
  })
}
