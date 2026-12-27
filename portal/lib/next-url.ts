/** 只接受本站内的地址，防止借跳转把人带到别的网站。不合适的一律去家长中心 */
export function safeNext(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/')) return '/parent'
  const u = URL.canParse(next, 'http://island.invalid') ? new URL(next, 'http://island.invalid') : null
  return u?.origin === 'http://island.invalid' && !u.pathname.startsWith('//') ? u.pathname + u.search : '/parent'
}
