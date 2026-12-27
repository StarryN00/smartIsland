// 家长下载自己家的数据。只含平台的表，各应用自己的数据由各应用导出
import { kids } from './auth.ts'
import { all, one } from './db.ts'

export function exportAccount(accountId: number) {
  const account = one<{ login: string; created_at: string; consent_at: string }>('SELECT login, created_at, consent_at FROM accounts WHERE id = ?', accountId)!
  return {
    exportedAt: new Date().toISOString(), account,
    kids: kids(accountId).map(({ id, account_id: _, ...kid }) => ({
      ...kid,
      pointEvents: all('SELECT project, amount, reason, created_at FROM point_events WHERE kid_id = ? ORDER BY id', id),
      dailyStats: all('SELECT day, project, points, seconds FROM daily_stats WHERE kid_id = ? ORDER BY day, project', id),
      progress: all<{ project: string; data: string; updated_at: string }>('SELECT project, data, updated_at FROM progress WHERE kid_id = ? ORDER BY project', id).map(p => ({ ...p, data: JSON.parse(p.data) as unknown })),
    })),
  }
}
export function download(name: string, data: object) {
  const file = `${name}-${new Date().toLocaleDateString('sv')}.json`
  return new Response(JSON.stringify(data, null, 2), { headers: {
    'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `attachment; filename*=UTF-8\'\'${encodeURIComponent(file)}`,
  } })
}
