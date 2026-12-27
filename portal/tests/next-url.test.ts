import { expect, test } from 'vitest'
import { safeNext } from '@/lib/next-url'

test('解锁后只跳到本站的页面', () => {
  expect(safeNext('/play/calligraphy/a/3/review')).toBe('/play/calligraphy/a/3/review')
  for (const bad of [undefined, ['/a'], 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', '/.//evil.example', 'javascript:alert(1)']) expect(safeNext(bad)).toBe('/parent')
})
