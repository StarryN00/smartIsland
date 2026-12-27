import { join } from 'node:path'
import type { NextConfig } from 'next'

// 各独立应用各占一个 /play/<id> 前缀，由门户转发。地址在构建时写死，改了要重新 build
const CALLIGRAPHY = process.env.CALLIGRAPHY_URL ?? 'http://127.0.0.1:3210'

const config: NextConfig = {
  devIndicators: false,
  turbopack: { root: join(import.meta.dirname, '..') },
  async rewrites() {
    return [
      { source: '/play/calligraphy', destination: `${CALLIGRAPHY}/play/calligraphy` },
      { source: '/play/calligraphy/:path*', destination: `${CALLIGRAPHY}/play/calligraphy/:path*` },
    ]
  },
}
export default config
