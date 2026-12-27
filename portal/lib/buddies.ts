import raw from '../../shared/buddies.js'

export interface Buddy { id: string; name: string; need: number; tier: number }
/** 全站共用的伙伴，画法见 shared/buddies.js */
export const buddies = raw as unknown as {
  list: Buddy[]; tiers: string[]
  get(id: string): Buddy; draw(id: string): string; unlocked(points: number): Buddy[]; fromLegacyIndex(i: unknown): string
}
