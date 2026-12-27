// 把书法原来单独的数据库和照片，搬进共用数据库的某个账户下。旧数据只读不改，可以重复运行
// 用法：npm run migrate-legacy -w calligraphy -- --from <旧目录> --login <账号>
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { parseArgs } from 'node:util'


type Row = Record<string, string | number | null>

export interface Report { kids: number; skipped: number; assignments: number; photos: number; missing: string[]; backup: string | null }

export async function migrateLegacy(from: string, account: string): Promise<Report> {
  const { AVATARS, DEFAULT_NICKNAME, insertKid, kids, MAX_KIDS, parseLogin, UserError } = await import('@island/platform/auth')
  const { db, one, run, storageDir, tx } = await import('@island/platform/db')
  const { migrateCalligraphy, photoDir } = await import('../lib/db.ts')
  if (!existsSync(join(from, 'data.db'))) throw new UserError(`没有找到旧数据库：${join(from, 'data.db')}`)
  const source = realpathSync(from)
  mkdirSync(storageDir(), { recursive: true })
  if (source === realpathSync(storageDir())) throw new UserError('旧目录和共用目录是同一个，不用迁移')
  const { login } = parseLogin(account)
  migrateCalligraphy()
  const owner = one<{ id: number }>('SELECT id FROM accounts WHERE login = ?', login)
  if (!owner) throw new UserError('没有这个账号，请先在网站上注册')
  db().exec(`CREATE TABLE IF NOT EXISTS calligraphy_imports (source TEXT NOT NULL, old_id INTEGER NOT NULL, kid_id INTEGER NOT NULL, PRIMARY KEY (source, old_id))`)

  // 在副本上读，旧库连同没合并的 WAL 都不会被动到
  const temp = mkdtempSync(join(storageDir(), 'migrate-'))
  let old: DatabaseSync | undefined
  try {
    for (const f of ['data.db', 'data.db-wal']) if (existsSync(join(from, f))) copyFileSync(join(from, f), join(temp, f))
    old = new DatabaseSync(join(temp, 'data.db'))
    const rows = (sql: string, ...p: (string | number | null)[]) => old!.prepare(sql).all(...p) as Row[]
    const done = (id: number) => !!one('SELECT 1 FROM calligraphy_imports WHERE source = ? AND old_id = ?', source, id)
    const everyone = rows('SELECT * FROM children ORDER BY id'), todo = everyone.filter(c => !done(Number(c.id)))
    const report: Report = { kids: 0, skipped: everyone.length - todo.length, assignments: 0, photos: 0, missing: [], backup: null }
    if (!todo.length) return report
    // 注册时自动建的孩子还没用过的话，直接给第一个孩子用，不多留一个空档案
    const spare = kids(owner.id).find(k => k.nickname === DEFAULT_NICKNAME && k.grade === null && !one('SELECT 1 FROM calligraphy_profiles WHERE kid_id = ?', k.id))
    if (kids(owner.id).length + todo.length - (spare ? 1 : 0) > MAX_KIDS) throw new UserError(`这个账户最多 ${MAX_KIDS} 个孩子，放不下旧数据里的 ${todo.length} 个`)

    mkdirSync(join(storageDir(), 'backup'), { recursive: true })
    report.backup = join(storageDir(), 'backup', `before-migrate-${new Date().toISOString().replace(/[:.]/g, '-')}.db`)
    db().prepare('VACUUM INTO ?').run(report.backup)

    // 先复制照片再写库：中途断掉只会多出几张没人用的图，重跑即可
    const files = new Set(readdirSync(join(from, 'photos'), { withFileTypes: true }).filter(f => f.isFile()).map(f => f.name))
    for (const c of todo) for (const r of rows(`SELECT file FROM photos WHERE assignment_id IN (SELECT id FROM assignments WHERE child_id = ?1)
        UNION SELECT file FROM crops WHERE assignment_id IN (SELECT id FROM assignments WHERE child_id = ?1)`, c.id)) {
      const name = String(r.file)
      if (!files.has(name)) { report.missing.push(name); continue }
      try { copyFileSync(join(from, 'photos', name), join(photoDir(), name), constants.COPYFILE_EXCL) }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e }
      report.photos++
    }

    tx(() => {
      const put = (table: string, r: Row) => {
        const k = Object.keys(r)
        return run(`INSERT INTO ${table} (${k.join(', ')}) VALUES (${k.map(() => '?').join(', ')})`, ...Object.values(r))
      }
      for (const c of todo) {
        const reuse = c === todo[0] ? spare?.id : undefined
        if (reuse) run('UPDATE kids SET nickname = ?, grade = ? WHERE id = ?', String(c.nickname), Number(c.grade), reuse)
        const kid = reuse ?? insertKid(owner.id, { nickname: String(c.nickname), avatar: AVATARS[0], grade: Number(c.grade) })
        put('calligraphy_profiles', { kid_id: kid, literacy: c.literacy, char_count: c.char_count, repeats: c.repeats, grid: c.grid, warmup: c.warmup ?? 1, words: c.words ?? 1, created_at: c.created_at })
        run('INSERT INTO calligraphy_imports (source, old_id, kid_id) VALUES (?,?,?)', source, Number(c.id), kid)
        report.kids++
        for (const { child_id: _, analysis_id, ...a } of rows('SELECT * FROM assignments WHERE child_id = ? ORDER BY id', c.id)) {
          const was = a.id
          // 打印好的字帖上印着作业编号，能不变就不变，这样还没交的字帖仍然认得出
          const free = !one('SELECT 1 FROM assignments WHERE id = ?', was)
          const id = put('assignments', { ...a, id: free ? was : null, kid_id: kid })
          report.assignments++
          const of = (table: string, key: string, v: string | number | null) => rows(`SELECT * FROM ${table} WHERE ${key} = ? ORDER BY rowid`, v)
          const items = new Map(of('items', 'assignment_id', was).map(i => [i.id, put('items', { ...i, id: null, assignment_id: id })]))
          const item = (v: string | number | null) => v === null ? null : items.get(v) ?? null
          for (const p of of('photos', 'assignment_id', was)) put('photos', { ...p, id: null, assignment_id: id })
          for (const p of of('crops', 'assignment_id', was)) put('crops', { ...p, assignment_id: id, item_id: item(p.item_id) })
          for (const n of of('analyses', 'assignment_id', was)) {
            const nid = put('analyses', { ...n, id: null, assignment_id: id, ...(n.status === 'running' ? { status: 'failed', error: '批改被中断了，请重新批改' } : {}) })
            if (n.id === analysis_id) run('UPDATE assignments SET analysis_id = ? WHERE id = ?', nid, id)
            for (const e of of('evaluations', 'analysis_id', n.id)) put('evaluations', { ...e, id: null, analysis_id: nid, item_id: item(e.item_id) })
            for (const f of of('feedback', 'analysis_id', n.id)) put('feedback', { ...f, analysis_id: nid, item_id: item(f.item_id) })
            for (const x of of('corrections', 'analysis_id', n.id)) put('corrections', { ...x, id: null, analysis_id: nid, item_id: item(x.item_id) })
          }
        }
      }
    })
    return report
  } finally { old?.close(); rmSync(temp, { recursive: true, force: true }) }
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '../..'), env = join(root, 'portal/.env.local')
  if (existsSync(env)) process.loadEnvFile(env)
  process.env.STORAGE_DIR ??= join(root, 'storage')
  const { values: v } = parseArgs({ options: { from: { type: 'string' }, login: { type: 'string' } } })
  if (!v.from || !v.login) { console.error('用法：npm run migrate-legacy -w calligraphy -- --from ./storage --login <账号>'); process.exit(1) }
  try {
    const r = await migrateLegacy(resolve(v.from), v.login)
    console.log(`搬好了 ${r.kids} 个孩子、${r.assignments} 份作业、${r.photos} 张图片。${r.skipped ? `${r.skipped} 个孩子以前搬过，跳过了。` : ''}`)
    if (r.missing.length) console.log(`有 ${r.missing.length} 张图片在旧目录里找不到：${r.missing.join('、')}`)
    if (r.backup) console.log(`搬之前的共用数据库备份在 ${r.backup}`)
  } catch (e) { console.error(e instanceof Error && e.constructor.name === 'UserError' ? e.message : e); process.exitCode = 1 }
}
