import { BuddyHouse } from '@/components/BuddyHouse'
import { TopBar } from '@/components/TopBar'
import { requireTrial } from '@/lib/guest'

export default async function Me() {
  const trial = await requireTrial()
  return <main><TopBar title="伙伴屋" daysLeft={trial.daysLeft} /><BuddyHouse /></main>
}
