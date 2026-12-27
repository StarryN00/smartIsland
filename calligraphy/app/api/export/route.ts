import { kids } from '@island/platform/auth'
import { download } from '@island/platform/export'
import { getSession } from '@/lib/auth'
import { fail } from '@/lib/http'
import { exportKid } from '@/lib/repo'

/** 家长中心的「下载书法记录」 */
export async function GET() {
  const s = await getSession()
  if (!s?.parent) return fail(new Error('请先到家长中心输入密码'), 403)
  return download('聪明岛-书法', { exportedAt: new Date().toISOString(), kids: kids(s.account.id).map(k => ({ nickname: k.nickname, ...exportKid(k.id) })) })
}
