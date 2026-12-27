import { apiAssignment } from '@/lib/http'
import { sheetInput } from '@/lib/repo'
import { sheetPdf } from '@/lib/sheet'

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { a, bad } = await apiAssignment(ctx)
  if (bad) return bad
  return new Response(Buffer.from(await sheetPdf(sheetInput(a))), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="lianzi-${a.seq}.pdf"`, 'cache-control': 'no-store' },
  })
}
