import { getSession } from '@/lib/auth'
import { readPhoto } from '@/lib/files'
import { isMyImage } from '@/lib/repo'

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const s = await getSession(), { name } = await params
  if (!s) return new Response('请先登录', { status: 401 })
  if (!isMyImage(s.account.id, name)) return new Response('没有这张图片', { status: 404 })
  try {
    // 不让浏览器留存：退出登录后，这台设备上不该还能打开
    return new Response(new Uint8Array(await readPhoto(name)), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' } })
  } catch { return new Response('没有这张图片', { status: 404 }) }
}
