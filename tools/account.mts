// 管理账户的小工具：npm run invite 查看邀请码；npm run reset-password -- <账号> 重置密码；npm run restore-account -- <账号> 恢复 30 天内删除的账户
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..'), env = join(root, 'portal/.env.local')
if (existsSync(env)) process.loadEnvFile(env) // 和门户用同一份配置
process.env.STORAGE_DIR ??= join(root, 'storage')
const { inviteCode, resetPassword, restoreAccount, UserError } = await import('../packages/platform/auth.ts')

const [cmd, login] = process.argv.slice(2)
try {
  if (cmd === 'invite') console.log(`邀请码：${inviteCode()}`)
  else if (cmd === 'reset-password' && login) console.log(`临时密码：${await resetPassword(login)}\n这个账号已在所有设备上退出，请登录后到家长中心改掉密码。`)
  else if (cmd === 'restore-account' && login) { restoreAccount(login); console.log('账户恢复了，用原来的密码登录。') }
  else { console.error('用法：npm run invite、npm run reset-password -- <账号>、npm run restore-account -- <账号>'); process.exitCode = 1 }
} catch (e) {
  if (!(e instanceof UserError)) throw e
  console.error(e.message); process.exitCode = 1
}
