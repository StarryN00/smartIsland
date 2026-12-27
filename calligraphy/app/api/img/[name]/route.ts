import { readPhoto } from '@/lib/files'

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    return new Response(new Uint8Array(await readPhoto((await params).name)), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable' },
    })
  } catch { return new Response('没有这张图片', { status: 404 }) }
}
