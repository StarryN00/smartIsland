import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, expect, test } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'migrate-')), from = join(dir, 'old')
Object.assign(process.env, { STORAGE_DIR: join(dir, 'new'), REGISTRATION: 'open' })
mkdirSync(join(from, 'photos'), { recursive: true })
const A = await import('@island/platform/auth')
const repo = await import('@/lib/repo')
const { all, db, one } = await import('@/lib/db')
const { migrateLegacy } = await import('../scripts/migrate-legacy')
afterAll(() => { db().close(); rmSync(dir, { recursive: true, force: true }) })

/** 用提交记录里改造前的建表语句造一个旧库，保证和真实旧数据的结构一样 */
function legacy() {
  const src = execFileSync('git', ['show', '0378e81:calligraphy/lib/db.ts'], { cwd: import.meta.dirname, encoding: 'utf8' })
  const d = new DatabaseSync(join(from, 'data.db'))
  d.exec(src.slice(src.indexOf('const SCHEMA = `') + 16, src.indexOf('\n`\n')))
  d.exec(`ALTER TABLE children ADD COLUMN warmup INTEGER NOT NULL DEFAULT 1; ALTER TABLE children ADD COLUMN words INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE items ADD COLUMN word TEXT; ALTER TABLE feedback ADD COLUMN best INTEGER;
    INSERT INTO children (id, nickname, grade, literacy, char_count, repeats) VALUES (1,'小明',2,900,8,5),(2,'小红',1,300,6,4);
    INSERT INTO assignments (id, child_id, seq, kind, status, focus, repeats, grid, grade, analysis_id) VALUES (1,1,1,'diagnostic','done','[]',5,'tian',2,7),(9,2,1,'diagnostic','todo','[]',4,'tian',1,NULL);
    INSERT INTO items (id, assignment_id, idx, char, kind, dim, reason) VALUES (31,1,0,'大','char',NULL,'r'),(32,1,1,'小','char',NULL,'r'),(33,9,0,'天','char',NULL,'r');
    INSERT INTO photos (assignment_id, file, page) VALUES (1,'1-a.jpg',1),(1,'1-gone.jpg',NULL);
    INSERT INTO crops VALUES (1,32,'1-32-b.jpg');
    INSERT INTO analyses (id, assignment_id, status, source, model) VALUES (6,1,'failed','ai','m'),(7,1,'done','ai','m');
    INSERT INTO evaluations (analysis_id, item_id, dim, score) VALUES (7,32,'heng',3),(7,NULL,'neat',4);
    INSERT INTO feedback (analysis_id, item_id, praise) VALUES (7,32,'好');
    INSERT INTO corrections (analysis_id, item_id, dim, old_score, new_score, reason, who) VALUES (7,32,'heng',2,3,'理由','妈妈');`)
  d.close()
  for (const f of ['1-a.jpg', '1-32-b.jpg']) writeFileSync(join(from, 'photos', f), f)
}

test('旧数据完整搬到指定账户下，关联都对得上；重复运行不会重复', async () => {
  legacy()
  const before = readFileSync(join(from, 'data.db'))
  await expect(migrateLegacy(from, 'me@b.cc')).rejects.toThrow('先在网站上注册')
  const reg = (login: string) => A.register({ login, password: 'password', consent: true }, login)
  // 别人家先占了 1 号作业，导入时要换号
  const other = A.sessionOf(await reg('other@b.cc'))!
  repo.saveProfile(other.kid!.id, { grade: 1 })
  expect(repo.currentAssignment(other.kid!.id)).toBe(1)
  const me = A.sessionOf(await reg('me@b.cc'))!.account.id

  expect(await migrateLegacy(from, 'me@b.cc')).toMatchObject({ kids: 2, skipped: 0, assignments: 2, photos: 2, missing: ['1-gone.jpg'] })
  const [ming, hong, extra] = A.kids(me)
  expect(extra).toBeUndefined() // 注册时自动建的空档案给小明用了
  expect(repo.child(ming.id)).toMatchObject({ nickname: '小明', grade: 2, literacy: 900 })
  const [a] = repo.assignments(ming.id)
  expect(a.id).not.toBe(1)
  const small = repo.items(a.id)[1]
  expect(small.char).toBe('小')
  expect(repo.crops(a.id)).toEqual(new Map([[small.id, '1-32-b.jpg']]))
  expect(repo.evaluations(a.analysis_id!)).toEqual([{ item_id: small.id, dim: 'heng', score: 3 }, { item_id: null, dim: 'neat', score: 4 }])
  expect(repo.feedback(a.analysis_id!)[0]).toMatchObject({ item_id: small.id, praise: '好' })
  expect(repo.corrections(ming.id)[0]).toMatchObject({ char: '小', who: '妈妈' })
  expect(repo.assignments(hong.id)[0].id).toBe(9) // 编号没被占就不变
  expect([repo.isMyImage(me, '1-a.jpg'), repo.isMyImage(other.account.id, '1-a.jpg')]).toEqual([true, false])

  const count = () => ['kids', 'assignments', 'items', 'photos', 'analyses', 'evaluations'].map(t => one<{ n: number }>(`SELECT COUNT(*) n FROM ${t}`)!.n)
  const n = count()
  expect(await migrateLegacy(from, 'me@b.cc')).toMatchObject({ kids: 0, skipped: 2 })
  expect(count()).toEqual(n)
  expect(readFileSync(join(from, 'data.db')).equals(before)).toBe(true)
  expect(all('PRAGMA foreign_key_check')).toEqual([])
})
