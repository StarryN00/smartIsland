# 聪明岛门户：用户体系与系统架构

> 这份文档交给执行方（AI 或人）照着实现。产品层面的"为什么"见 [prd-portal.md](prd-portal.md)，视觉见 [../design/style-preview.html](../design/style-preview.html)。
> 三份文档冲突时，以本文为准。

## 0. 先读这一节

### 0.1 要做成什么

把两个互相独立的项目，合成一个带账户的门户：

| 现在 | 之后 |
|---|---|
| 聪明岛（数独）：零依赖纯网页，存档在浏览器 localStorage | 仍是纯网页、仍能双击打开；放进门户后，登录用户的存档和积分同步到服务器 |
| 每天写好几个字（书法）：Next.js + SQLite，无登录，自带 `children` 表 | 仍是独立应用，和门户共用同一个数据库、同一套登录和孩子档案，数据按家庭隔离 |
| 无 | 门户（新应用）：注册登录、孩子档案、首页（按科目分区）、伙伴屋、家长中心、积分记账 |

### 0.2 已经定下来的事

1. **内容分两层：科目 → 项目**。数独属于数学，硬笔书法属于语文。
2. **登录的是家长，玩的是孩子**。一个家长账户下有多个孩子档案，积分和进度按孩子存。
3. **三种进入方式**：游客、快捷注册（注册完直接玩）、完整档案。
4. **伙伴是全站的**，不属于某个项目；积分解锁，孩子选一个放在首页。
5. **视觉**：门户用"科学手账"风格，项目可以有自己的主题（书法用水墨）。
6. **多个应用，共用一个数据库**。门户、书法各是一个独立应用，以后的新项目也可以是独立应用；账户、孩子、积分只有一份，都在共用的数据库里。
7. **游客只能试玩 3 天**。从第一次打开算起，3 天后必须注册或登录才能继续；试玩期间的进度在注册时保留。
8. **代码仓库**：`git@github.com:StarryN00/smartIsland.git`。

### 0.3 用户还没拍板、本文先按默认值做的事

实现时按"默认"做，并保证以后能改而不用重构。

| 问题 | 默认 | 以后怎么改 |
|---|---|---|
| 对谁开放注册 | 邀请码注册（`REGISTRATION=invite`） | 环境变量切换 `open` / `invite` / `closed` |
| 登录方式 | 账号（邮箱或手机号，当作普通字符串，不验证）+ 密码 | 预留 `login_type` 字段，以后可加验证码登录 |
| 找回密码 | 命令行脚本重置（见 4.7） | 接入邮件或短信后再做自助找回 |
| 游客试玩期间能玩什么 | 数独全部开放；书法需登录（要存照片、要调 AI） | 改项目注册表里的 `guest` 字段 |
| 科目 | 语文、数学已启用；英语、科学占位 | 改注册表 |
| 部署在哪 | 不绑定：所有应用在同一台机器上，共用一个数据目录 | 见第 9 节 |

### 0.4 硬约束

- **数独双击 `index.html` 仍然能玩**。根目录下的 `index.html`、`core/`、`games/`、`audio/`、`css/` 保持零依赖、普通 `<script>`、不用 ES 模块、不用构建工具。
- **现有测试必须继续通过**：根目录 `node --test tests/*.test.js`；书法 `npm test` 和 `npm run typecheck`。
- **Next.js 版本是 16，和常见写法有差别**。写代码前先读 `node_modules/next/dist/docs/` 里对应的说明（见 `calligraphy/AGENTS.md`），不要凭记忆写。
- **代码注释和界面文字用中文**。
- **孩子的信息只收昵称、头像（预设里选）、年级**。不收真实姓名、生日、学校、照片头像。
- **不引入新的重型依赖**：数据库用 Node 自带的 `node:sqlite`（书法项目已经在用），密码用 `node:crypto` 的 scrypt，校验用已有的 `zod`，样式用普通 CSS。不加 ORM、不加 Tailwind、不加第三方登录库。
- 仓库是 `git@github.com:StarryN00/smartIsland.git`，现状已作为第一次提交。之后每个阶段单独提交。**不要提交**：`node_modules`、`.next`、任何 `storage/`（里面有孩子的作业照片和数据库）、`.env.local`。

---

## 1. 总体架构

```
浏览器（只认一个地址，由门户应用对外）
        ▼
门户应用 portal/（Next.js，端口 3200）—— 唯一的入口
 ├─ 自己的页面      /  /welcome  /login  /register  /who  /me  /parent
 ├─ 平台接口        /api/play/*   /api/guest/*
 ├─ 数独（静态文件） /play/sudoku/            ← 由根目录的文件同步过来
 └─ 转发            /play/calligraphy/*  ──▶ 书法应用 calligraphy/（Next.js，端口 3210）
                    以后的新应用同理，各占一个 /play/<id>/ 前缀

两个应用都通过同一个库 packages/platform 读写
        ▼
同一个 SQLite 文件 + 照片目录（STORAGE_DIR）
```

关键取舍：

- **多个应用、一个数据库**。每个应用独立开发、独立启动；账户、会话、孩子、积分、存档这些"平台表"只有一份。
- **平台逻辑只写一遍**，放在 `packages/platform`（登录校验、取当前孩子、加积分、读写存档、注册表）。每个应用引用它，不许自己另写一套去读写平台表。
- **门户是唯一入口**。它把 `/play/calligraphy/*` 转发给书法应用（用 Next 的 rewrites）。这样浏览器看到的是同一个站点，Cookie 天然共用，开发和上线都不需要另配反向代理来分流。
- **数独不重写**。它是纯静态文件，通过"启动脚本 + 三个接口"接入。
- **所有应用必须在同一台机器上**。SQLite 是一个文件，多个进程同时读写没问题（WAL 模式），但不能跨机器。哪天要把应用分到不同机器，就得换成 PostgreSQL 这类数据库；为此，SQL 语句都集中在 `packages/platform` 和各应用自己的数据层里，不要散落在页面中。

### 多个进程共用一个 SQLite 文件的规则

- 每个进程打开时都设：`journal_mode = WAL`、`foreign_keys = ON`、`busy_timeout = 5000`。
- 写操作用短事务，`BEGIN IMMEDIATE` 开始；事务里不做网络请求、不调 AI。
- **表的归属**：平台表只由 `packages/platform` 里的 `migrate()` 建和改。各应用只建、只改自己的表；新应用的表名加应用前缀（如 `english_*`）。书法现有的表名不加前缀，作为例外保留。
- 每个应用启动时都调用 `migrate()`，它必须能重复执行（`CREATE TABLE IF NOT EXISTS` 加补列）。
- 应用可以读平台表（比如取孩子昵称），但写平台表必须走 `packages/platform` 提供的函数。
- 限流计数存在数据库里，不存在进程内存里（否则各应用各算各的）。

---

## 2. 目录结构

```
学习/
├─ package.json                  新增：npm workspaces，只用来把下面几个包连起来
├─ index.html  core/  games/  audio/  css/  tests/  tools/     数独（单机版），保持可双击、零依赖
├─ shared/                       新增：浏览器端共用的普通 JS / CSS（数独和各应用都引入）
│  ├─ theme.css                  设计变量（从风格预览里提取）
│  ├─ buddies.js                 伙伴数据和画法（全局变量 IslandBuddies）
│  └─ buddies.css                伙伴的线条和动画
├─ packages/platform/            新增：服务器端共用库（TypeScript）
│  ├─ db.ts                      打开共用数据库、migrate()
│  ├─ auth.ts                    密码、会话、getSession / requireAccount / requireKid
│  ├─ kids.ts  points.ts  progress.ts  guest.ts
│  └─ registry.ts                科目和项目注册表
├─ portal/                       新增：门户应用
│  ├─ app/                       page.tsx、welcome/ login/ register/ who/ me/ parent/、api/play/*、api/guest/*
│  ├─ public/play/sudoku/        同步脚本生成，不进版本库
│  └─ scripts/                   sync-sudoku.mjs、reset-password.ts、backup.ts
├─ calligraphy/                  书法应用，留在原地
│  └─ scripts/migrate-legacy.ts  新增：把旧的 children 迁到平台的 kids
├─ storage/                      共用数据目录：data.db、photos/（不进版本库）
├─ design/  tasks/
└─ deploy-nas.sh                 单机版数独的发布脚本，保留
```

- Next 应用引用工作区里的 TypeScript 包需要相应配置（如 `transpilePackages`），以 `node_modules/next/dist/docs/` 里的说明为准。
- 书法应用要设 `basePath: '/play/calligraphy'`，这样它生成的所有链接和资源地址都带这个前缀，转发后才对得上。
- 书法原来的数据在 `calligraphy/storage/`，迁移时搬到根目录的 `storage/`（见 7.2）。
- `.claude/launch.json` 里加上 `portal` 的启动项。

---

## 3. 数据模型

全部在一个共用的 SQLite 文件里。下面是**平台表**，由 `packages/platform/db.ts` 的 `migrate()` 负责。沿用书法项目 `lib/db.ts` 的做法：`CREATE TABLE IF NOT EXISTS`，用 `add(table, column, type)` 补列。时间统一存 UTC 的 ISO 字符串。

```sql
-- 家长账户
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login TEXT NOT NULL UNIQUE,            -- 邮箱或手机号，存之前去空格、转小写
  login_type TEXT NOT NULL,              -- 'email' | 'phone'，按格式判断
  password_hash TEXT NOT NULL,           -- scrypt$N$r$p$盐$哈希
  consent_at TEXT NOT NULL,              -- 同意隐私说明的时间
  created_at TEXT NOT NULL,
  disabled_at TEXT,
  deleted_at TEXT                        -- 软删除，同时把 login 改名，让原账号可以重新注册
);

-- 会话
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,           -- sha256(令牌)；令牌本身只在 Cookie 里
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kid_id INTEGER REFERENCES kids(id) ON DELETE SET NULL,   -- 当前在玩的孩子
  parent_until TEXT,                     -- 家长中心的解锁有效期
  created_at TEXT NOT NULL, last_seen TEXT NOT NULL, expires_at TEXT NOT NULL
);

-- 孩子档案
CREATE TABLE kids (
  id INTEGER PRIMARY KEY AUTOINCREMENT,  -- 编号不重复使用，旧设备上没发完的进度不会记到新孩子头上
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,                -- 1～8 个字
  avatar TEXT NOT NULL,                  -- 预设头像的编号
  grade INTEGER,                         -- 1～6；快捷注册时为空
  buddy TEXT NOT NULL DEFAULT 'dou',     -- 选中的伙伴
  points INTEGER NOT NULL DEFAULT 0,     -- 总积分，等于 point_events 之和，只增不减
  settings TEXT NOT NULL DEFAULT '{}',   -- JSON：声音开关等
  created_at TEXT NOT NULL,
  deleted_at TEXT                        -- 软删除
);
CREATE INDEX i_kids_account ON kids(account_id);

-- 积分流水（账本）
CREATE TABLE point_events (
  id INTEGER PRIMARY KEY,
  kid_id INTEGER NOT NULL REFERENCES kids(id) ON DELETE CASCADE,
  project TEXT NOT NULL,                 -- 'sudoku' | 'calligraphy' | 'portal'
  amount INTEGER NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,                  -- 给家长看的原因，如 '过关' '今日一题'
  idem_key TEXT NOT NULL,                -- 幂等键，防止重复提交
  created_at TEXT NOT NULL,
  UNIQUE (kid_id, idem_key)
);

-- 每天每个项目的积分和时长（家长报告用）
CREATE TABLE daily_stats (
  kid_id INTEGER NOT NULL REFERENCES kids(id) ON DELETE CASCADE,
  day TEXT NOT NULL,                     -- 'YYYY-MM-DD'，按客户端本地日期
  project TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kid_id, day, project)
);

-- 项目存档：项目自己定义内容，门户只负责存取
CREATE TABLE progress (
  kid_id INTEGER NOT NULL REFERENCES kids(id) ON DELETE CASCADE,
  project TEXT NOT NULL,
  data TEXT NOT NULL,                    -- JSON，上限 256 KB
  rev INTEGER NOT NULL DEFAULT 1,        -- 每次写入加 1
  updated_at TEXT NOT NULL,
  PRIMARY KEY (kid_id, project)
);

-- 登录失败记录（限流用）
CREATE TABLE login_attempts (
  id INTEGER PRIMARY KEY, login TEXT NOT NULL, ip TEXT NOT NULL, at TEXT NOT NULL
);
```

**不进数据库、写在代码里的**：科目和项目注册表（`packages/platform/registry.ts`）、伙伴列表（`shared/buddies.js`）、预设头像。

**伙伴解锁不存表**：由 `kids.points >= 伙伴的分数线` 直接算出。

### 书法自己的表（归书法应用管）

- `children` 表改名为 `calligraphy_profiles`，主键改为 `kid_id`（指向 `kids.id`），只留书法自己的设置：`literacy, char_count, repeats, grid, warmup, words`。`nickname`、`grade` 改从 `kids` 读。
- `assignments.child_id` 改名为 `kid_id`。
- 其他表不动。

---

## 4. 用户体系

### 4.1 三种身份

| 身份 | 怎么判断 | 能做什么 |
|---|---|---|
| 游客（试玩期内） | 没有有效会话，试玩没到期 | 玩注册表里对游客开放的项目；进度和积分只存在本机浏览器 |
| 游客（试玩到期） | 没有有效会话，试玩已到期 | 只能看到欢迎页、注册页、登录页 |
| 已登录、未选孩子 | 有会话，`kid_id` 为空 | 只能去"谁来玩"或家长中心 |
| 已登录、已选孩子 | 有会话，`kid_id` 有值 | 全部功能 |

家长中心另需"家长解锁"：重新输入一次密码，15 分钟内有效（`sessions.parent_until`）。刚注册或登录时已经输过密码，所以直接解锁 15 分钟；家长中心有「锁上，交给孩子」可以提前锁。

### 4.2 页面与流程

```
/welcome ──「先玩玩看」──▶ /（游客首页）
    │
    └─「注册 / 登录」
         ├─ /register：账号 + 密码 + 邀请码（invite 模式）+ 勾选同意
         │     └─ 成功：建账户 → 自动建孩子"小探险家"→ 建会话并选中 → 并入本机游客进度（见 4.6）→ 跳到 /
         └─ /login：账号 + 密码
               └─ 成功：建会话 → 孩子只有一个则直接选中并跳到 /，否则跳到 /who
/who     选孩子；可"添加孩子"（昵称、头像、年级）
/        首页：问候、今日任务、继续上次、按科目分区的项目入口
/me      伙伴屋：选伙伴、看积分
/parent  家长中心（需家长解锁）：孩子管理、学习报告、改密码、导出和删除数据、退出登录
```

- 未登录访问 `/`：试玩期内直接显示游客首页（需登录的项目带锁和"注册后可玩"），顶部显示"还能试玩 N 天"；第一次来的访客先到 `/welcome`；试玩到期的跳到 `/welcome?trial=over`。
- 快捷注册后，首页用一张便签提醒"给小探险家起个名字"，不强制。
- 每个账户最多 5 个孩子。

### 4.3 注册和登录的规则

- **账号**：去首尾空格、转小写。含 `@` 记为 `email`，全是数字（可带 `+`）记为 `phone`，其他格式拒绝。不发验证码。
- **密码**：8～72 个字符，不做复杂度要求。
- **哈希**：`crypto.scrypt`，参数 N=16384、r=8、p=1、盐 16 字节、输出 64 字节；比较用 `timingSafeEqual`。
- **注册模式**（环境变量 `REGISTRATION`）：`open` 谁都能注册；`invite` 需要填对 `INVITE_CODE`；`closed` 关闭注册。
- **限流**：同一账号或同一 IP，15 分钟内失败 10 次后，这 15 分钟内一律拒绝。注册接口同一 IP 每小时最多 5 次。计数存在 `login_attempts` 表里。
- **错误提示不泄露账号是否存在**：登录失败统一提示"账号或密码不对"。

### 4.4 会话

- 登录成功生成 32 字节随机令牌（base64url），放进 Cookie `island_sid`：`HttpOnly`、`SameSite=Lax`、`Path=/`，生产环境加 `Secure`。数据库只存 `sha256(令牌)`。
- 有效期 30 天，滑动续期：每次请求若 `last_seen` 超过 1 天就更新 `last_seen` 和 `expires_at`。
- 退出登录删除当前会话；改密码后删除该账户的其他全部会话。
- **所有非 GET 的接口检查 `Origin` 请求头**，必须等于 `PUBLIC_ORIGIN`。

权限检查写在数据层，不要只靠中间件。`packages/platform/auth.ts` 提供三个函数，**每个应用**的页面、Server Action、接口都只用它们取身份（各应用读的是同一个 Cookie、同一张 `sessions` 表）：

```ts
getSession(): { account, kid | null } | null   // 不强制
requireAccount(): { account }                  // 没登录 → 跳 /login（接口返回 401）
requireKid(): { account, kid }                 // 没选孩子 → 跳 /who（接口返回 409）
```

**凡是按 id 取数据的地方，必须同时校验这条数据属于当前账户**（书法的作业、照片接口尤其要注意，见 7.2）。

### 4.5 游客试玩 3 天

- **从什么时候算**：访客第一次点"先玩玩看"时，服务器发一个 Cookie `island_guest`，内容是"开始时间 + 签名"（用 `GUEST_SECRET` 做 HMAC）。有效期 1 年，`HttpOnly`、`SameSite=Lax`。
- **怎么判断**：`packages/platform/guest.ts` 提供 `guestState()`，返回 `{ startedAt, endsAt, expired }`。门户首页、`boot.js`、所有对游客开放的页面都用它。时长写成常量 `TRIAL_DAYS = 3`。
- **到期之后**：门户页面跳到 `/welcome?trial=over`，文案是"试玩结束啦，注册后可以继续，之前的进度都还在"；`boot.js` 返回跳转（见第 6 节）。本机的游客存档不删，注册后照常并入。
- **没有 Cookie 的访客**直接访问项目地址：先跳到 `/welcome`，不自动开始试玩。
- **能绕过，接受**：清掉浏览器数据可以重新试玩 3 天，但进度也一起没了。游客在服务器上没有任何数据，这个漏洞不值得再加防护。
- **单机版数独不受影响**：双击打开和 NAS 上的那一份没有试玩期，一直能玩。

**试玩期和越权是两回事，越权检查不能省。** 试玩期管的是"没登录的人能用多久"。越权指的是"登录了的甲家长，去看乙家长孩子的作业和照片"，这只能靠每次取数据时校验归属来防（见 4.4 和 7.2）。

### 4.6 游客进度并入

数独单机版的存档在 localStorage 的 `smart-island:v1` 里（结构见 `core/store.js`）。

- 游客在门户里玩数独时，仍然用这个键、这套结构，行为和单机版一致。
- 注册成功，或登录后选中孩子时，如果本机有游客存档，且**这个孩子还没有数独存档**，前端调用 `POST /api/guest/merge`，把整个存档发上去。服务器：
  1. 把 `games.sudoku` 和 `settings` 按 7.1 的形状写入 `progress`；
  2. 把 `points` 记一笔积分（`project='portal'`，`reason='游客进度并入'`，`idem_key='guest-merge'`，上限 20000）；
  3. 伙伴取 `buddy`（新 id）；只有旧的序号 `pet` 时，用 `fromLegacyIndex` 换算；`days` 写入 `daily_stats`。
- 并入成功后，前端把本机存档改名为 `smart-island:v1:merged`，不删除。
- 孩子已有数独存档时不自动并入，在家长中心提供"用这台设备上的进度覆盖"（需确认）。

这同一套逻辑也用来迁移家里孩子现在的进度，不需要另写迁移。

### 4.7 找回密码

这一期没有邮件和短信，所以不做自助找回。提供脚本：

```bash
npm run reset-password -- <账号>
```

脚本生成一个临时密码打印出来，并删除该账户的全部会话。登录页写一句"忘记密码请联系管理员"。

### 4.8 数据的导出和删除

家长中心提供：

- **删除孩子**：软删除（写 `deleted_at`），30 天后由清理脚本彻底删除，包括书法照片。
- **删除账户**：需再输一次密码；立即使会话失效，数据同样 30 天后清除。
- **导出**：下载一个 JSON，包含账户下所有孩子的档案、积分流水、每日统计、各项目存档。书法的数据由书法应用自己导出，是另一个 JSON；照片只列文件名。
- **恢复**：孩子在家长中心恢复；账户用 `npm run restore-account -- <账号>`。最后一个孩子不能单独删。
- 改了收集、保存或发送数据的方式，要同步改 `/privacy` 页面。

---

## 5. 注册表：科目、项目、伙伴

### 5.1 科目和项目（`packages/platform/registry.ts`）

```ts
export const SUBJECTS = [
  { id: 'chinese', name: '语文', color: '#F2604A' },
  { id: 'math',    name: '数学', color: '#4FA8E0' },
  { id: 'english', name: '英语', color: '#9B7EDE', soon: true },
  { id: 'science', name: '科学', color: '#6CBF5A', soon: true },
] as const

export const PROJECTS = [
  { id: 'calligraphy', subject: 'chinese', name: '墨香书院', what: '硬笔书法',
    href: '/play/calligraphy', theme: 'ink', grades: [1, 6], guest: 'none',
    points: { perEvent: 200, perDay: 1000 } },
  { id: 'sudoku', subject: 'math', name: '数独山谷', what: '数独',
    href: '/play/sudoku/', theme: 'notebook', grades: [1, 6], guest: 'trial',
    points: { perEvent: 200, perDay: 6000 } },
] as const
```

- 首页完全由注册表生成。加一个项目，只需加一行，再提供它的页面。
- `guest`：`'trial'` 试玩期内游客可玩，`'none'` 必须登录。
- `points`：单次和单日的积分上限，服务器据此拒绝不合理的上报。
- 某个科目的项目超过 5 个时，再加科目页 `/s/[subject]`；这一期不做。

### 5.2 伙伴（`shared/buddies.js`）

普通脚本，定义全局变量 `IslandBuddies = { list, tiers, get(id), draw(id), unlocked(points), fromLegacyIndex(i) }`。数独直接用 `<script>` 引入；门户用 `<Script>` 引入同一个文件，画出来的 SVG 字符串用 `dangerouslySetInnerHTML` 放进页面。

画法和动画直接从 [../design/style-preview.html](../design/style-preview.html) 的"伙伴屋"部分搬过来（`BUDDIES` 数组、`draw()`、相关 CSS 动画）。

| id | 名字 | 形象 | 分数线 | 档位 |
|---|---|---|---|---|
| `dou` | 豆豆 | 蛋形小机器人 | 0 | 普通 |
| `owl` | 咕咕 | 猫头鹰 | 200 | 普通 |
| `cat` | 喵喵 | 小猫 | 600 | 活泼 |
| `dino` | 角角 | 小恐龙 | 1200 | 活泼 |
| `rocket` | 飞飞 | 小火箭 | 2000 | 闪亮 |
| 待定 | 待定 | 待设计 | 3000 | 闪亮 |
| 待定 | 待定 | 待设计 | 4500 | 闪亮 |
| `ufo` | 星星 | 飞碟外星人 | 6500 | 传说 |

- 两个待定的伙伴，形象要等用户决定；先按 6 个实现，列表要能直接加项。
- 旧存档里的 `pet` 是序号 0～7，`fromLegacyIndex` 按分数线一一对应到新 id；对应到待定位置的，退回到已解锁里分数线最高的那个。
- 动画只在首页、伙伴屋、过关弹窗里播放；`prefers-reduced-motion` 时全部关闭。
- 伙伴打招呼的台词变了，数独的录音要用 `tools/make-voice.sh` 重新生成（见根目录 README）。

---

## 6. 接口

页面上的表单（注册、登录、选孩子、孩子管理）用 Server Action。下面这些 JSON 接口都在门户应用里，是给纯静态的数独用的，也是以后其他静态项目接入的方式。有服务器的应用（如书法）不调这些接口，直接用 `packages/platform` 的函数。

所有接口：响应带 `Cache-Control: no-store`；非 GET 检查 `Origin`；身份从 Cookie 取，**不接受用请求里的 `kid` 当身份**。

### `GET /api/play/boot.js?project=sudoku`

返回一段 JavaScript（不是 JSON），用 `<script>` 同步加载，这样数独不需要改成异步启动。

```js
window.__ISLAND_BOOT__ = {
  mode: 'kid',                       // 'kid' | 'guest'
  project: 'sudoku', subject: '数学',
  home: '/', me: '/me', register: '/register',   // 门户里各页面的地址
  kid: { id: 3, nickname: '小宇', points: 1280, buddy: 'owl' },
  progress: { /* 这个项目的存档 */ }, rev: 12,
  trial: null                        // 游客时为 { endsAt: '2027-01-02T08:00:00Z', daysLeft: 2 }
};
```

- 游客在试玩期内：`mode: 'guest'`，没有 `kid`、`progress`，带 `trial`。
- 游客试玩到期，或项目的 `guest` 是 `'none'`：返回 `location.replace('/welcome?trial=over')`（没开始过试玩的返回 `/welcome`）。
- 已登录但没选孩子：返回 `location.replace('/who')`。
- 输出时对 JSON 做转义（`<` 换成 `\u003c`），防止存档内容截断脚本。

### `PUT /api/play/progress`

请求 `{ project, kid, rev, data }`。`rev` 等于库里的值才写入，写入后 `rev + 1`，返回 `{ rev }`。不相等返回 409 和 `{ rev, data }`（服务器上的版本）。`data` 超过 256 KB 返回 413。

### `POST /api/play/points`

请求 `{ project, kid, amount, reason, key, day }`。在一个事务里：插入 `point_events`、更新 `kids.points`、更新 `daily_stats`。返回 `{ points }`。

- `key` 重复：不重复加分，返回当前积分（幂等）。
- `amount` 超过单次上限，或当天累计超过单日上限：返回 422，不加分。
- 每个孩子每分钟最多 60 次（按 `point_events` 里最近一分钟的条数算）。

### `POST /api/play/time`

请求 `{ project, kid, day, seconds }`，累加到 `daily_stats`。单次最多 300 秒。

### `POST /api/guest/merge`

请求 `{ project: 'sudoku', kid, legacy, replace? }`（`legacy` 是 `smart-island:v1` 的完整内容；`replace` 要先解锁家长区）。规则见 4.6。返回 `{ merged, points }`。

---

## 7. 现有项目怎么接入

### 7.1 数独

目标：同一份代码，三种运行方式。

| 方式 | 怎么判断 | 存档 | 外壳 |
|---|---|---|---|
| 单机（双击或 NAS） | 没有 `window.__ISLAND_BOOT__` | localStorage，和现在完全一样 | 自带首页、伙伴屋、家长页 |
| 门户 · 游客 | `mode === 'guest'` | localStorage，同一个键 | 门户的外壳；顶栏显示"还能试玩 N 天" |
| 门户 · 已登录 | `mode === 'kid'` | 服务器 | 门户的外壳 |

要改的地方：

1. **`core/store.js`**：加一层后端。
   - 没有启动信息或是游客：行为不变。
   - 已登录：初始数据用 `boot.kid`（积分、伙伴）和 `boot.progress` 组装成现有的 `data` 结构，这样 `game.js` 不用改。`boot.progress` 的形状是 `{ game: <原来的 data.games.sudoku>, settings: <原来的 data.settings> }`。
   - `save()`：把上面这个形状的对象延迟 2 秒合并后 `PUT /api/play/progress`；页面隐藏或关闭时用 `navigator.sendBeacon` 补发一次。遇到 409：提示"在别的设备上玩过了，正在更新"，然后刷新页面。
   - 声音开关等设置这一期跟着数独自己的存档走；`kids.settings` 留给以后门户级的设置。
   - 换伙伴在门户的 `/me` 里做（Server Action），数独里只读 `boot.kid.buddy`。
2. **`core/app.js`**：
   - `Island.addPoints(n, reason)`：已登录时先在本地加上（界面立即变化），再 `POST /api/play/points`；`key` 用"日期 + 随机串"生成。失败时不回滚显示，下次启动以服务器为准。现有调用处补上 `reason`。
   - 计时：已登录时每 60 秒把累计的秒数 `POST /api/play/time`。
   - 门户模式下：进入 `#/` 时直接跳到数独自己的首页（`#/game/sudoku`）；数独首页的返回按钮回 `boot.home`；积分按钮去 `/me`；不显示"家长入口"、伙伴屋、备份恢复。
   - 游客模式下，数独首页显示一条"还能试玩 N 天，注册后进度不会丢"的提示，带去 `/register` 的按钮。内容不设限。
3. **伙伴**：`core/ui.js` 里的 `PETS` 和 `pet()` 换成 `shared/buddies.js`。单机版的 `index.html` 也引入这个文件（相对路径 `shared/buddies.js`），`deploy-nas.sh` 的打包列表加上 `shared`。
4. **同步脚本 `portal/scripts/sync-sudoku.mjs`**：把根目录的 `core/ games/ audio/ css/ shared/` 复制到 `portal/public/play/sudoku/`，并生成门户版 `index.html`：在 `core/store.js` 之前插入 `<script src="/api/play/boot.js?project=sudoku"></script>`，给所有脚本和样式地址加版本号。Next 会去掉结尾的斜杠，所以页面地址是 `/play/sudoku`，靠 `<base>` 让相对路径对得上。挂在 `portal` 的 `predev` 和 `prebuild` 上。
5. **样式**：这一期数独的界面样式不重做，只换伙伴和顶栏颜色。按新风格重做数独界面是单独的任务。

### 7.2 书法

书法保持独立应用，代码留在 `calligraphy/`。

1. **接到门户后面**：设 `basePath: '/play/calligraphy'`；门户的 rewrites 把这个前缀转发到 `http://localhost:3210`。书法不再直接对外，用户只通过门户的地址访问。Server Action 对来源地址有校验，经过转发后可能需要在书法的 Next 配置里声明允许的来源，以文档为准并实际测过。
2. **换数据库**：`lib/db.ts` 改为打开共用的 `STORAGE_DIR/data.db`（通过 `packages/platform/db.ts`），照片目录也用 `STORAGE_DIR/photos`。书法自己的建表语句留在书法里。
3. **表的改动**：
   - `children` 表改名为 `calligraphy_profiles`，主键改为 `kid_id`（指向 `kids.id`），只留书法自己的设置：`literacy, char_count, repeats, grid, warmup, words`。`nickname`、`grade` 改从 `kids` 读。
   - `assignments.child_id` 改名为 `kid_id`。其他表不动。
4. **去掉自己的"选孩子"**：原来的首页（选孩子、建孩子）删掉；`/c/[id]` 变成书法的首页，孩子从 `requireKid()` 来，网址里不再带孩子 id。第一次进入、还没有 `calligraphy_profiles` 记录时，显示原来建档表单里书法专用的那部分（识字量等），年级默认取 `kids.grade`。没登录的访问一律跳到门户的 `/login`。
5. **权限**（最容易出事的地方，和游客试玩期无关，必须做）：
   - `/a/[id]`、`/a/[id]/result`、`/a/[id]/review` 以及 `api/assignments/[id]`、`api/photos/[id]`、`api/img/[name]`：取到作业或照片后，必须确认它的 `kid_id` 属于当前账户，否则返回 404。
   - `api/img/[name]` 现在只按文件名取图，要改成先查这张图属于哪份作业，再校验。
   - 家长批改页（review）和设置页需要家长解锁。
6. **积分**：这一期不发积分，只把入口留好：批改完成时调用平台的 `awardPoints(kidId, 'calligraphy', amount, reason, key)`，`amount` 为 0 时跳过。分值在积分那一期定。
7. **AI 批改**：按孩子记录每天调用次数，默认每个孩子每天最多 5 次，超出改为家长手动批改。
8. **顶栏**：书法页面顶部加上公共顶栏（回门户首页、"语文 › 墨香书院"、当前孩子、积分），样式用 `shared/theme.css` 的水墨主题。其余界面这一期不重做。
9. **旧数据迁移 `calligraphy/scripts/migrate-legacy.ts`**：`npm run migrate-legacy -- --from ./storage --login <账号>`。把旧库里 `children` 的每一行建成该账户下的孩子（写进共用库的 `kids` 和 `calligraphy_profiles`），其余表的数据原样导入并改写 `kid_id`，照片复制到共用目录。迁移前先备份；脚本要能重复运行而不重复建数据。

### 7.3 以后的新项目

- **独立应用**（有自己的服务器逻辑）：新建一个目录，引用 `packages/platform`，设 `basePath: '/play/<id>'`，在门户的 rewrites 里加一条转发；自己的表加前缀；身份用 `requireKid()`，加分用 `awardPoints()`。不一定要用 Next.js，但必须跑在同一台机器上、用同一个数据库文件，并且通过平台库（或照它的规则）校验会话。
- **纯静态项目**：放在 `portal/public/play/<id>/`，用 `boot.js` 和第 6 节的接口，做法同数独。
- 两种都要在注册表里加一行。

---

## 8. 界面和主题

- **设计变量** `shared/theme.css`：从风格预览的 `:root` 和 `.theme-ink` 提取。变量名固定：`--paper --paper-2 --grid --ink --soft --accent --font-title --font-body --stroke --r-card --r-btn --shadow`，外加五个色板色。主题通过 `data-theme="notebook" | "ink"` 切换。
- **门户页面**照风格预览实现：首页（①）、进入方式（④）、伙伴屋（⑤）。
- **公共顶栏**是一个组件：返回、路径（如"数学 › 数独山谷"）、当前孩子、积分、声音开关。门户和书法各有一个 React 组件（结构和类名一致，样式都来自 `shared/theme.css`）；数独沿用自己的 `topbar()`，只对齐外观。
- **字体**：标题的手写字体目前用的是苹果系统自带字体，别的系统没有。需要内嵌一款可免费商用的中文手写字体，并做子集化；选哪款由用户定，没定之前用圆体兜底。
- **适配**：以平板横屏和手机竖屏为主。按钮最小 48px。正文对比度达到 WCAG AA。
- **孩子的界面不出现需要打字的地方**，除了家长操作的表单。

---

## 9. 配置和部署

环境变量（两个应用的值必须一致；各自的 `.env.local`，提供 `.env.example`）：

| 变量 | 说明 | 默认 |
|---|---|---|
| `STORAGE_DIR` | 共用的数据库和照片目录，写绝对路径 | 仓库根目录下的 `storage/` |
| `PUBLIC_ORIGIN` | 对外的地址，如 `https://island.example.com`；用于 `Origin` 校验和 Cookie 的 `Secure` | `http://localhost:3200` |
| `GUEST_SECRET` | 给游客试玩 Cookie 签名的密钥 | 不设时自动生成，存在 `STORAGE_DIR/guest-secret` |
| `CALLIGRAPHY_URL` | 门户转发书法的目标地址。构建时写死，改了要重新 build | `http://127.0.0.1:3210` |
| `REGISTRATION` | `open` / `invite` / `closed` | `invite` |
| `INVITE_CODE` | 邀请码 | 不设时自动生成，存在 `STORAGE_DIR/invite-code`，用 `npm run invite` 查看 |
| `BACKUP_DIR` | 备份放在哪里，最好是另一块硬盘。只在 `portal/.env.local` 里设 | `STORAGE_DIR/backup` |
| `CONTACT` | 隐私说明页上的联系方式 | 不设时写「联系管理员」 |
| `AI_DAILY_LIMIT` | 每个孩子每天最多用几次 AI 批改 | 5 |
| `AI_*` | 书法批改，沿用现有变量 | 不开启 |

- 运行：Node 24 以上。门户端口 3200（对外），书法端口 3210（只监听本机，不对外）。每个应用只跑一个实例，全部在同一台机器上。根目录提供 `npm run dev` 和 `npm start`，一次把两个应用都启动。
- 对外开放时前面必须有 HTTPS 的反向代理，并把真实 IP 传进来（限流要用）。
- 备份：每天用 SQLite 的 `VACUUM INTO` 导出一份数据库，连同 `photos/` 一起留 7 天。提供 `npm run backup`。照片用硬链接，不重复占空间。
- 门户部署在云服务器，见 `deploy/`；单机版数独仍在 NAS。注意之前的记录：NAS 上的 Docker 需要 sudo 密码，纯静态站点走的是 Web Station。

---

## 10. 分期和验收

每个阶段结束都要：现有测试通过、数独双击能玩、提交一次。

### 阶段 0：准备（已完成）

- 根目录加 `package.json`（workspaces）；新建 `packages/platform`（先只有 `db.ts` 和空的 `migrate()`）、`shared/theme.css`、`shared/buddies.js`。
- 新建 `portal/` 应用骨架，配好对书法的转发；书法设 `basePath`。
- **验收**：通过门户地址 `http://localhost:3200/play/calligraphy` 能完整使用书法（出作业、上传、批改、看图）；书法的 `npm test`、`npm run typecheck` 通过。

### 阶段 1：门户外壳（没有账户）（已完成）

> 数独和单机版的伙伴也在这一步换成了新的（原计划在阶段 3），否则门户和数独里的伙伴对不上。
> 当时用的临时开关 `ACCOUNTS_READY` 在阶段 2 已经去掉。

- 首页、欢迎页、伙伴屋（数据暂时读本机存档）；注册表；数独同步脚本，数独以游客方式在 `/play/sudoku/` 运行；游客试玩 3 天。
- **验收**：从 `/` 能进数独并正常玩；首页样子和风格预览一致；手机和平板宽度下不错位；把试玩开始时间改到 3 天前，首页和 `/play/sudoku/` 都跳到欢迎页并提示注册，篡改 Cookie 内容无效。

### 阶段 2：账户和孩子（已完成）

> - 账户逻辑在 `packages/platform/auth.ts`，不依赖 Next；取 Cookie 和跳转在各应用的 `lib/auth.ts`。
> - 给 AI 参考的「家长改分记录」只取自己家的，不同账户互不影响。

- 第 3 节的表；注册、登录、退出、会话、限流；"谁来玩"、添加孩子；家长解锁；书法改用共用数据库、接入登录和权限；旧数据迁移脚本；重置密码脚本。
- **验收**：
  - 两个账户互相看不到对方的孩子、作业、照片（直接改网址里的 id 也不行）；
  - 邀请码错误不能注册；连续输错 10 次密码被暂时锁定；
  - 快捷注册后不填任何孩子信息就能进书法；
  - 在门户登录后进书法不用再登录；在门户退出后书法也立即失效；
  - 门户和书法同时在写数据库时不报"数据库被锁"；
  - 上述每条都有自动化测试。

### 阶段 3：数独同步和积分（已完成）

> 和最初设计不同的地方：
> - **不丢分**：没发出去的积分和存档先留在浏览器里（按孩子分开），断网或关页面后，下次打开接着发。代码在 `core/remote.js`，只有门户版加载。
> - **写接口要带 `kid`**：只用来核对页面打开时的孩子和现在登录的是不是同一个，不一致返回 409（`reason: 'kid'`）。身份仍只取自 Cookie。
> - **409 带 `reason`**：`rev` 是别的设备改过，`kid` 是换了孩子。回复丢失时，客户端会把同一份内容原样重发，和服务器上的一样就接着用，不当成冲突。
> - **多了 `POST /api/play/buddy`**：数独过关弹窗里的「让它陪我」要存到账户。服务器会检查积分够不够。
> - **并入**：账户里只有一个孩子时自动并入；有几个孩子时先问「是谁玩的」。家长中心的覆盖只针对当前选中的孩子，换下来的存档留在 `progress` 的 `sudoku:replaced`。
> - 单机版和门户的网址不同，浏览器存档不通，所以家长中心可以导入单机版的备份文件（走同一个并入接口）。
> - 数独单日积分上限从 3000 提到 6000（一局九宫格就有 700 分左右）；按服务器收到的时间算最近 24 小时。
> - 每日统计按 `TZ` 对应的本地日期，部署到时区不同的机器上要设 `TZ=Asia/Shanghai`。

- `boot.js` 和三个接口；`store.js`、`app.js` 的改造；游客进度并入；伙伴全站化；家长中心的学习报告（按科目汇总 `daily_stats`）。
- **验收**：
  - 同一个孩子在两台设备上登录，进度和积分一致；
  - 游客玩过之后注册，进度和积分都还在；
  - 重复提交同一个 `key` 只加一次分；超过上限的上报被拒绝；
  - 单机版（双击）行为和改造前一致。

### 阶段 4：收尾（已完成）

- 数据导出、删除孩子和账户、清理脚本、备份脚本、隐私说明页、`.env.example`、README。
- `packages/platform/maintain.ts` 负责备份和彻底清除，`calligraphy/lib/cleanup.ts` 清没有记录在用的照片。`tools/run-all.mjs` 在 `npm start` 时每小时检查一次，当天没做过就先备份再清理。以后部署时若不用 `npm start`，要另外安排每天运行 `node tools/maintain.mts daily`。
- 新应用若自己存文件，也要写一个清理函数，在 `tools/maintain.mts` 里调用。
- 部署：云服务器，`https://island.token1024.cn`，邀请码注册。一个容器跑两个应用，只监听本机 18510，nginx 转发并用 `X-Forwarded-For $remote_addr` 覆盖访客地址（限流要用）。脚本和配置在 `deploy/`。

### 不在这次范围里

积分能换什么、排行榜、付费、社交；验证码登录和自助找回密码；数独和书法界面按新风格重做；科目页；新项目。

---

## 11. 测试要求

- 账户、会话、权限、积分、存档、游客试玩都要有 vitest 测试，用临时目录里的 SQLite。平台库的测试放在 `packages/platform` 里。
- 重点测这几类：越权访问（别人的孩子、作业、照片）、幂等（重复加分）、并发（存档 `rev` 冲突）、限流、游客并入只能发生一次。
- 数独改动后，手动走一遍：单机双击、门户游客、门户登录三种方式各玩通一关。
- 界面改动要在浏览器里实际打开看过，包括手机宽度。
