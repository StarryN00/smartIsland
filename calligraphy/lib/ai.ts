// AI 接口。两种接法：Claude 官方 SDK，或任何 OpenAI 兼容的多模态模型（千问、豆包等），在 .env.local 里选
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import OpenAI from 'openai'
import { z } from 'zod'
import { DIMS } from './dims'

const dims = DIMS.map(d => d.id) as [string, ...string[]]
export const Reply = z.object({
  items: z.array(z.object({
    no: z.number().describe('题号'),
    seen: z.boolean().describe('照片里能看到这个字的练习，并且看得清'),
    photo: z.number().nullable().describe('自备本子时，这个字在第几张照片；字帖填 null'),
    box: z.array(z.number()).nullable().describe('自备本子时，这个字所有抄写的范围 [左,上,右,下]，单位是该照片的像素；字帖填 null'),
    scores: z.array(z.object({ dim: z.enum(dims), score: z.number().describe('1 到 5 的整数') })),
    praise: z.string().nullable().describe('写得好的地方，没有就 null'),
    problem: z.string().nullable().describe('最主要的一个问题，写得好就 null'),
    tip: z.string().nullable().describe('下次怎么改，一句话'),
    best: z.number().nullable().describe('字帖上写得最好的是第几格，从 1 数；自备本子填 null'),
  })),
  consistency: z.number().describe('大小一致，1 到 5 的整数'),
  neat: z.number().describe('卷面整洁，1 到 5 的整数'),
  praise: z.string().describe('给孩子的一句总评'),
})
export type Reply = z.infer<typeof Reply>

export type Part = { text: string } | { image: Buffer }
export interface Answer { reply: Reply; model: string; tokensIn: number | null; tokensOut: number | null }

const env = (k: string) => process.env[k]?.trim() || undefined
export type AiStatus = { ready: boolean; provider: 'claude' | 'openai' | 'none'; model: string }

/** AI_PROVIDER 没填就当作没配置，不会在家长不知情时把照片发出去 */
export function aiStatus(): AiStatus {
  const provider = env('AI_PROVIDER')
  if (provider === 'claude') return { ready: true, provider, model: env('AI_MODEL') ?? 'claude-opus-5-6' }
  if (provider === 'openai') {
    const model = env('AI_MODEL') ?? ''
    return { ready: !!(model && env('AI_BASE_URL') && env('AI_API_KEY')), provider, model }
  }
  return { ready: false, provider: 'none', model: '' }
}

export async function ask(system: string, parts: Part[]): Promise<Answer> {
  const { provider, model } = aiStatus()
  return provider === 'claude' ? askClaude(model, system, parts) : askOpenAI(model, system, parts)
}

async function askClaude(model: string, system: string, parts: Part[]): Promise<Answer> {
  // 没填 AI_API_KEY 时，SDK 会自己找 ANTHROPIC_API_KEY 或 ant auth login 的登录
  const client = new Anthropic({ ...(env('AI_API_KEY') ? { apiKey: env('AI_API_KEY') } : {}), timeout: 5 * 60_000 })
  const res = await client.beta.messages.parse({
    model, max_tokens: 16000, system,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'medium', format: betaZodOutputFormat(Reply) },
    messages: [{
      role: 'user',
      content: parts.map(p => 'text' in p
        ? { type: 'text' as const, text: p.text }
        : { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: p.image.toString('base64') } }),
    }],
  })
  if (res.stop_reason !== 'end_turn' || !res.parsed_output) throw new BadReply(`模型没有给出完整结果（${res.stop_reason}）`)
  return { reply: res.parsed_output, model: res.model, tokensIn: res.usage.input_tokens, tokensOut: res.usage.output_tokens }
}

async function askOpenAI(model: string, system: string, parts: Part[]): Promise<Answer> {
  const client = new OpenAI({ apiKey: env('AI_API_KEY'), baseURL: env('AI_BASE_URL'), timeout: 5 * 60_000 })
  const res = await client.chat.completions.create({
    model,
    messages: [
      { role: 'system', content: `${system}\n\n只输出一个 JSON 对象，不要别的文字，格式符合这个 JSON Schema：\n${JSON.stringify(z.toJSONSchema(Reply))}` },
      {
        role: 'user',
        content: parts.map(p => 'text' in p
          ? { type: 'text' as const, text: p.text }
          : { type: 'image_url' as const, image_url: { url: `data:image/jpeg;base64,${p.image.toString('base64')}` } }),
      },
    ],
  })
  const text = res.choices[0]?.message.content ?? ''
  return { reply: parseReply(text), model: res.model || model, tokensIn: res.usage?.prompt_tokens ?? null, tokensOut: res.usage?.completion_tokens ?? null }
}

export class BadReply extends Error {}

/** 从回复里取出 JSON（有的模型会包一层代码块）并按格式校验 */
export function parseReply(text: string): Reply {
  const from = text.indexOf('{'), to = text.lastIndexOf('}')
  let json: unknown
  try { json = JSON.parse(text.slice(from, to + 1)) } catch { throw new BadReply('模型返回的不是 JSON') }
  const r = Reply.safeParse(json)
  if (!r.success) throw new BadReply('模型返回的内容缺了字段')
  return r.data
}

/** 把接口错误翻译成家长看得懂的话 */
export function explain(e: unknown): string {
  if (e instanceof BadReply) return `${e.message}，请再试一次`
  const kinds: [new (...a: never[]) => Error, string][] = [
    [Anthropic.AuthenticationError, '密钥不正确或没有登录'], [OpenAI.AuthenticationError, '密钥不正确'],
    [Anthropic.PermissionDeniedError, '这个账号不能用这个模型'], [OpenAI.PermissionDeniedError, '这个账号不能用这个模型'],
    [Anthropic.NotFoundError, '找不到这个模型，检查 AI_MODEL'], [OpenAI.NotFoundError, '找不到这个模型，检查 AI_MODEL 和 AI_BASE_URL'],
    [Anthropic.RateLimitError, '请求太多，过一会儿再试'], [OpenAI.RateLimitError, '请求太多或额度用完了'],
    [Anthropic.APIConnectionError, '连不上 AI 服务，检查网络'], [OpenAI.APIConnectionError, '连不上 AI 服务，检查网络和 AI_BASE_URL'],
  ]
  for (const [K, msg] of kinds) if (e instanceof K) return `AI 批改失败：${msg}`
  return `AI 批改失败：${e instanceof Error ? e.message.slice(0, 160) : '未知错误'}`
}
