import { buddies } from '@/lib/buddies'

/** 内容只来自 shared/buddies.js 里写死的 SVG */
export const BuddyPic = ({ id, className = '' }: { id: string; className?: string }) =>
  <span className={`buddy ${className}`} dangerouslySetInnerHTML={{ __html: buddies.draw(id) }} />
