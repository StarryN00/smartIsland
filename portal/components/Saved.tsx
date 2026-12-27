import type { Visitor } from '@/lib/auth'
import { AccountSave } from '@/lib/useSave'

/** 登录了就用账户里的存档，游客用浏览器里的。key：换孩子后重新开始 */
export const Saved = ({ v, children }: { v: Visitor; children: React.ReactNode }) => v.kid ? <AccountSave key={v.kid.id} text={v.save}>{children}</AccountSave> : children
