import { join } from 'node:path'
import type { NextConfig } from 'next'
import { BASE } from './lib/base.ts'

const config: NextConfig = {
  basePath: BASE,
  serverExternalPackages: ['sharp', 'hanzi-writer-data'],
  devIndicators: false,
  turbopack: { root: join(import.meta.dirname, '..') },
}
export default config
