// 数据维护。npm run backup 马上备份；npm run cleanup 清除过期数据；daily 由 npm start 每小时调用，一天只做一次
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..'), env = join(root, 'portal/.env.local')
if (existsSync(env)) process.loadEnvFile(env) // 和门户用同一份配置
process.env.STORAGE_DIR ??= join(root, 'storage')
const M = await import('../packages/platform/maintain.ts'), { sweepPhotos } = await import('../calligraphy/lib/cleanup.ts')

const cmd = process.argv[2]
if (!['backup', 'cleanup', 'daily'].includes(cmd)) { console.error('用法：npm run backup，或 npm run cleanup'); process.exit(1) }
if (cmd !== 'daily' || !M.backedUpToday()) {
  // 先备份再清理。备份失败会直接报错退出，不会接着删东西
  if (cmd !== 'cleanup') console.log(`备份好了：${M.backup()}`)
  if (cmd !== 'backup') {
    const { kids, accounts } = M.purge(), photos = sweepPhotos()
    console.log(`清理好了：彻底删除 ${accounts} 个账户、${kids} 个孩子、${photos} 张不用的图片。`)
  }
  const old = M.pruneBackups()
  if (old) console.log(`删掉了 ${old} 份过期的备份。`)
}
