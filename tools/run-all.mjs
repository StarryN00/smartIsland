// 一次启动门户和各应用：node tools/run-all.mjs dev|start。任何一个退出，就把其余的也停掉
import { spawn } from 'node:child_process'
import { join } from 'node:path'

const mode = process.argv[2]
if (!['dev', 'start'].includes(mode)) { console.error('用法：node tools/run-all.mjs dev|start'); process.exit(1) }
const root = join(import.meta.dirname, '..')
const kids = ['calligraphy', 'portal'].map(name =>
  spawn('npm', ['run', mode], { cwd: join(root, name), stdio: 'inherit', detached: true }))
let stopping = false
function stop(code) {
  if (stopping) return
  stopping = true
  // 每个应用单独一个进程组，连同 npm 拉起的子进程一起结束
  for (const k of kids) try { process.kill(-k.pid, 'SIGTERM') } catch { /* 已经退出 */ }
  process.exitCode = code
}
for (const k of kids) k.on('exit', code => stop(code ?? 0)).on('error', e => { console.error(e.message); stop(1) })
// 正式运行时每小时看一次，当天还没备份和清理就做。失败只打印，不影响网站，下个小时再试
if (mode === 'start') {
  const daily = () => spawn(process.execPath, [join(root, 'tools/maintain.mts'), 'daily'], { cwd: root, stdio: 'inherit' })
    .on('exit', code => { if (code) console.error('每日备份和清理没有成功，稍后会再试') }).on('error', e => console.error(e.message))
  setTimeout(daily, 10_000).unref()
  setInterval(daily, 3_600_000).unref()
}
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => stop(0))
