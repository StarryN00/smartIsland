import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = { title: '每天写好几个字', description: '孩子的硬笔书法练习' }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#e6efe8' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body><main>{children}</main></body></html>
}
