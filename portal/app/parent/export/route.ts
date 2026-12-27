import { download, exportAccount } from '@island/platform/export'
import { getSession } from '@/lib/auth'

export async function GET() {
  const s = await getSession()
  return s?.parent ? download('聪明岛', exportAccount(s.account.id)) : Response.json({ error: '请先到家长中心输入密码' }, { status: 403 })
}
