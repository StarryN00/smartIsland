import type { Metadata, Viewport } from 'next'
import '../../shared/theme.css'
import './globals.css'

export const metadata: Metadata = { title: '聪明岛', description: '边玩边学的小岛' }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FBF4E2' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN" data-theme="notebook"><body>{children}</body></html>
}
