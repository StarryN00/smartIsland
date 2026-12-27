import { expect, test } from 'vitest'
import { patchSave, readSave } from '@/lib/save'

test('坏掉的或没有的存档，当作刚开始', () => {
  for (const t of [null, '', '{', '[]', '{"points":"x"}']) expect(readSave(t)).toEqual({ points: 0, buddy: 'dou', voice: true, sudokuLevels: 0, sudokuDaily: false })
})
test('读得懂旧版存档，伙伴序号换成新伙伴', () => {
  const old = JSON.stringify({ points: 640, pet: 2, settings: { voice: false }, games: { sudoku: { levels: { a: {}, b: {} }, daily: { '2026-12-27': { done: true } } } } })
  expect(readSave(old, '2026-12-27')).toEqual({ points: 640, buddy: 'cat', voice: false, sudokuLevels: 2, sudokuDaily: true })
  expect(readSave(old, '2026-12-28').sudokuDaily).toBe(false)
})
test('换伙伴、关声音不碰存档里的其他内容', () => {
  const old = JSON.stringify({ points: 300, pet: 1, settings: { unlockAll: true }, days: { d: 1 }, games: { sudoku: { x: 1 } } })
  expect(JSON.parse(patchSave(patchSave(old, { buddy: 'dou' }), { voice: false })))
    .toEqual({ points: 300, pet: 1, buddy: 'dou', settings: { unlockAll: true, voice: false, sound: false }, days: { d: 1 }, games: { sudoku: { x: 1 } } })
  expect(readSave(patchSave(null, { voice: false }))).toMatchObject({ points: 0, voice: false })
})
