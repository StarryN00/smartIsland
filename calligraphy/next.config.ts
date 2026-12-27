import type { NextConfig } from 'next'

const config: NextConfig = {
  serverExternalPackages: ['sharp', 'hanzi-writer-data'],
  devIndicators: false,
  turbopack: { root: import.meta.dirname },
}
export default config
