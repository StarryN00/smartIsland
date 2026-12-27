import { BuddyHouse } from '@/components/BuddyHouse'
import { TopBar } from '@/components/TopBar'
import { requireVisitor } from '@/lib/auth'

export default async function Me() {
  const v = await requireVisitor()
  return <main><TopBar title="伙伴屋" kid={v.kid && { nickname: v.kid.nickname, avatar: v.kid.avatar }} daysLeft={v.daysLeft} /><BuddyHouse /></main>
}
