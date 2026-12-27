// 完整闭环：建档案 → 摸底 → 交照片 → AI 批改 → 家长改分 → 针对性作业。用临时目录，不碰真实数据
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'calligraphy-'))
process.env.STORAGE_DIR = dir
const platform = await import('@island/platform/db')
const { insertKid } = await import('@island/platform/auth')
const repo = await import('@/lib/repo')
const { itemDims, startAnalysis } = await import('@/lib/analyze')
const { ask, aiStatus, parseReply } = await import('@/lib/ai')
const { savePhoto } = await import('@/lib/files')
const { sheetSvgs } = await import('@/lib/sheet')
type Reply = import('@/lib/ai').Reply
type Assignment = import('@/lib/repo').Assignment

let server: Server, url = ''
let respond: (body: any) => { status?: number; json: unknown }
const calls: any[] = []
beforeAll(async () => {
  server = createServer((req, res) => {
    let s = ''
    req.on('data', d => { s += d }).on('end', () => {
      const body = JSON.parse(s)
      calls.push({ path: req.url, beta: req.headers['anthropic-beta'], body })
      const r = respond(body)
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json' }).end(JSON.stringify(r.json))
    })
  })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }) })
beforeEach(() => { calls.length = 0; for (const k of ['AI_PROVIDER', 'AI_MODEL', 'AI_BASE_URL', 'AI_API_KEY']) delete process.env[k] })

const useClaude = () => Object.assign(process.env, { AI_PROVIDER: 'claude', AI_API_KEY: 'test', ANTHROPIC_BASE_URL: url })
const useOpenAI = () => Object.assign(process.env, { AI_PROVIDER: 'openai', AI_API_KEY: 'test', AI_BASE_URL: `${url}/v1`, AI_MODEL: 'fake-vl' })
const photo = (a: Assignment, page = 0) => sharp(Buffer.from(sheetSvgs(repo.sheetInput(a))[page])).jpeg().toBuffer()
const replyFor = (a: Assignment, low: string[], box = false): Reply => ({
  items: repo.items(a.id).map(i => ({
    no: i.idx + 1, seen: true, photo: box ? 1 : null, box: box ? [100, 100, 500, 300] : null,
    scores: itemDims(i).map(dim => ({ dim, score: low.includes(dim) ? 2 : 5 })), praise: '写得稳', problem: null, tip: null, best: box ? null : 2,
  })), consistency: 4, neat: 5, praise: '真认真！',
})
const claudeMsg = (r: unknown, stop = 'end_turn') => ({
  id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: stop, stop_sequence: null,
  content: [{ type: 'text', text: JSON.stringify(r) }], usage: { input_tokens: 10, output_tokens: 20 },
})
let family = 0
/** 每次都是新的一家人 */
const newChild = (nickname: string) => {
  const account = platform.run('INSERT INTO accounts (login, login_type, password_hash, consent_at, created_at) VALUES (?,?,?,?,?)', `f${++family}`, 'email', '', '', '')
  const kid = insertKid(account, { nickname, avatar: 'sun', grade: null })
  repo.saveProfile(kid, { grade: 1 })
  return kid
}

test('表单越界的值会收回合理范围', () => {
  expect(repo.cleanProfile({ grade: '9', literacy: '99999', repeats: '100' })).toMatchObject({ grade: 6, literacy: 3500, repeats: 8 })
  expect(repo.cleanProfile({ grade: 2 })).toMatchObject({ literacy: 800, char_count: 8, repeats: 5 })
})

test('闭环：字帖照片 → Claude 批改 → 家长改分 → 下一份针对薄弱点', async () => {
  useClaude()
  const kid = newChild('小明')
  const id = repo.currentAssignment(kid)
  expect(repo.currentAssignment(kid)).toBe(id) // 没写完不会重复出题
  const a = repo.assignment(id)!
  expect(a.kind).toBe('diagnostic')
  expect(await savePhoto(a, await photo(a))).toEqual({ page: 1 })
  expect(repo.crops(id).size).toBe(repo.items(id).length)
  expect(() => repo.replaceAssignment(id)).toThrow('不能换')

  let n = 0
  respond = () => ({ json: claudeMsg(n++ === 0 ? { ...replyFor(a, []), items: [] } : replyFor(a, ['na', 'zhe'])) })
  await startAnalysis(id)
  expect(repo.latestAnalysis(id)).toMatchObject({ status: 'done', source: 'ai', tokens_in: 10 })
  expect(calls.length).toBe(2) // 第一次漏题，自动重试一次
  expect(calls[0].body).toMatchObject({ model: 'claude-opus-5-6', fallbacks: 'default' })
  expect(calls[0].beta).toContain('server-side-fallback-2026-07-01')
  expect(calls[0].body.messages[0].content.filter((c: any) => c.type === 'image').length).toBe(repo.items(id).length)
  expect(repo.assignment(id)!.status).toBe('done')

  // 家长改分：必须写原因，进入修正日志
  const ev = repo.evaluations(repo.assignment(id)!.analysis_id!)
  const target = ev.find(e => e.dim === 'zhe')!
  const changed = ev.map(e => ({ ...e, score: e.dim === 'zhe' ? 5 : e.score }))
  expect(() => repo.parentReview(id, changed, ' ', '妈妈')).toThrow('为什么')
  repo.parentReview(id, changed, '一年级能写出棱角就很好了', '妈妈')
  expect(repo.corrections(kid)[0]).toMatchObject({ old_score: 2, new_score: 5, who: '妈妈', model: 'claude-opus-5-6', later: null })
  expect(repo.evaluations(repo.assignment(id)!.analysis_id!).find(e => e.item_id === target.item_id && e.dim === 'zhe')!.score).toBe(5)
  expect(repo.correctionRate(kid)[0].changed).toBe(ev.filter(e => e.dim === 'zhe').length)

  const next = repo.assignment(repo.currentAssignment(kid))!
  expect(next).toMatchObject({ seq: 2, kind: 'targeted' })
  expect(repo.focusOf(next)).toEqual(['na'])
  expect(repo.items(next.id)[0]).toMatchObject({ kind: 'warmup', char: '横线' })
  expect(repo.items(next.id).find(i => i.kind === 'drill')).toMatchObject({ dim: 'na' })
  expect(repo.items(next.id).some(i => i.word)).toBe(true)
  expect(repo.feedback(repo.assignment(id)!.analysis_id!)[0].best).toBe(2)

  // 家长的修正会带进下一次批改的提示里
  for (let p = 0; p < sheetSvgs(repo.sheetInput(next)).length; p++) await savePhoto(next, await photo(next, p))
  expect(repo.crops(next.id).size).toBe(repo.items(next.id).length)
  respond = () => ({ json: claudeMsg(replyFor(next, [])) })
  await startAnalysis(next.id)
  expect(calls.at(-1).body.system).toContain('一年级能写出棱角就很好了')
  expect(repo.corrections(kid)[0].later).toBe(5)

  // 旧作业的字帖交到新作业里会被挡住
  const third = repo.assignment(repo.currentAssignment(kid))!
  await expect(savePhoto(third, await photo(a))).rejects.toThrow('另一次作业')
})

test('自备本子：整页发给模型，并按位置切出每个字', async () => {
  useClaude()
  const a = repo.assignment(repo.currentAssignment(newChild('小红')))!
  const plain = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#eee' } }).jpeg().toBuffer()
  expect(await savePhoto(a, plain)).toEqual({ page: null })
  respond = () => ({ json: claudeMsg(replyFor(a, [], true)) })
  await startAnalysis(a.id)
  expect(repo.latestAnalysis(a.id)!.status).toBe('done')
  expect(repo.crops(a.id).size).toBe(repo.items(a.id).length)
})

test('别人家的改分不会带进提示；AI 批改每个孩子每天有上限', async () => {
  useClaude()
  const a = repo.assignment(repo.currentAssignment(newChild('小蓝')))!
  await savePhoto(a, await photo(a))
  respond = () => ({ json: claudeMsg(replyFor(a, [])) })
  await startAnalysis(a.id)
  expect(calls.at(-1).body.system).not.toContain('一年级能写出棱角就很好了') // 上面小明家写的
  process.env.AI_DAILY_LIMIT = '1'
  expect(() => startAnalysis(a.id)).toThrow('用完了')
  delete process.env.AI_DAILY_LIMIT
})

test('OpenAI 兼容接口：能处理代码块包着的 JSON；出错时保留照片，可重新批改', async () => {
  useOpenAI()
  const a = repo.assignment(repo.currentAssignment(newChild('小刚')))!
  await savePhoto(a, await photo(a))
  respond = () => ({ status: 401, json: { error: { message: 'bad key' } } })
  await startAnalysis(a.id)
  expect(repo.latestAnalysis(a.id)).toMatchObject({ status: 'failed', error: 'AI 批改失败：密钥不正确' })
  expect(repo.photos(a.id).length).toBe(1)
  expect(repo.assignment(a.id)!.status).toBe('todo')
  respond = () => ({ json: { id: 'x', object: 'chat.completion', model: 'fake-vl', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: '```json\n' + JSON.stringify(replyFor(a, [])) + '\n```' } }], usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 } } })
  await startAnalysis(a.id)
  expect(repo.latestAnalysis(a.id)).toMatchObject({ status: 'done', model: 'fake-vl' })
})

test('没配置 AI 时不会外发照片，家长可以直接批改', async () => {
  const kid = newChild('小丽')
  const a = repo.assignment(repo.currentAssignment(kid))!
  await savePhoto(a, await photo(a))
  expect(aiStatus().ready).toBe(false)
  expect(() => startAnalysis(a.id, ask)).toThrow('还没有设置 AI')
  const s = repo.items(a.id).flatMap(i => itemDims(i).map(dim => ({ item_id: i.id, dim, score: dim === 'heng' ? 1 : 4 })))
  repo.parentReview(a.id, s, '', '')
  expect(repo.assignment(a.id)!.status).toBe('done')
  expect(repo.focusOf(repo.assignment(repo.currentAssignment(kid))!)).toEqual(['heng'])
  expect(calls.length).toBe(0)
})

test('学校在学的字：先占名额，换一份也保留；热身成绩不进薄弱项', () => {
  const kid = newChild('小青')
  expect(() => repo.currentAssignment(kid, '春 龘')).toThrow('龘')
  const id = repo.currentAssignment(kid, '左 左手 我的 吹 花')
  const school = (a: number) => repo.items(a).filter(i => i.kind === 'school').map(i => [i.char, repo.wordOf(i)?.w])
  const first = school(id)
  expect(first).toEqual([['左', '左手'], ['吹', expect.stringContaining('吹')], ['花', expect.stringContaining('花')], ['我', '我的']])
  const again = repo.replaceAssignment(id)
  expect(school(again)).toEqual(first)
  repo.parentReview(again, repo.items(again).flatMap(i => itemDims(i).map(dim => ({ item_id: i.id, dim, score: 5 }))), '', '')
  const next = repo.currentAssignment(kid), its = repo.items(next)
  expect(its.filter(i => i.kind === 'warmup').map(i => i.char)).toEqual(['横线', '竖线', '左斜', '右斜'])
  repo.parentReview(next, its.flatMap(i => itemDims(i).map(dim => ({ item_id: i.id, dim, score: i.kind === 'warmup' ? 1 : 5 }))), '', '')
  expect(repo.history(kid).every(r => r.score === 5)).toBe(true)
})

test('格式不对的回复会被拒绝', () => {
  expect(() => parseReply('抱歉')).toThrow('不是 JSON')
  expect(() => parseReply('{"items":[]}')).toThrow('缺了字段')
})
