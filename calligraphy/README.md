# 每天写好几个字

给自家孩子用的硬笔书法练习网站：出作业 → 纸上写 → 拍照上传 → 批改 → 针对薄弱点出下一份。
规划见 [../tasks/prd-calligraphy-practice.md](../tasks/prd-calligraphy-practice.md)。它是「聪明岛」门户下的一个独立应用。

## 运行

需要 Node.js 24 或更高版本。书法是聪明岛门户下的一个独立应用，依赖和启动都在**仓库根目录**进行：

```bash
npm install
npm run build
npm start
```

电脑上打开 <http://localhost:3200/play/calligraphy>。平板和手机连同一个 Wi-Fi，打开 `http://电脑的局域网地址:3200/play/calligraphy`
（在 Mac 上用 `ipconfig getifaddr en0` 查地址）。书法自己的端口 3210 只有本机能访问，由门户转发。登录和孩子档案都在门户里，没登录打开书法会跳到登录页。

改代码时在根目录用 `npm run dev`。只测书法：`npm test -w calligraphy`，类型检查 `npm run typecheck -w calligraphy`。

代码里的图片地址、`fetch` 和普通 `<a>` 要用 `lib/base.ts` 的 `url()` 加上地址前缀；`Link` 和 `redirect` 会自动加。

## 一份作业里有什么

按孩子平时的写法排：控笔线条（横线、竖线、左斜、右斜）→ 一个专项笔画 → 生字。每个字一行：范字、写几遍、带拼音的词语、再写词语。
开始前可以填学校在学的字，这些字会优先安排，剩下的再按薄弱项出。热身和词语可以在「家长设置」里关掉。

作业可以打印，也可以写在自己的拼音田字格本上，作业页里有本子写法的示意图。拍本子时尽量只拍这一页；拍横了可以在上传前转正。

## 开启 AI 批改

不开启也能用，由家长在页面上打分。开启后，作业照片会发给所选的 AI 服务。

把 `.env.example` 复制成 `.env.local`，选一种填好，再重新 `npm start`。每个孩子每天最多用 5 次，用 `AI_DAILY_LIMIT` 改：

- **Claude**：`AI_PROVIDER=claude`，默认模型 `claude-opus-5-6`。密钥填 `AI_API_KEY`；或者用 `ant auth login` 登录（或设置 `ANTHROPIC_API_KEY`），
  安装说明：<https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart>
- **OpenAI 兼容接口**（千问、豆包等）：`AI_PROVIDER=openai`，再填 `AI_BASE_URL`、`AI_MODEL`、`AI_API_KEY`。要选能看图的模型

## 数据

和门户共用仓库根目录的 `storage/`：`data.db` 是数据库，`photos/` 是照片。备份时先停掉网站，再复制整个文件夹。

以前单独存在 `calligraphy/storage/` 的旧数据，先在门户注册账号，再在仓库根目录运行（旧数据只读不改，可以重复运行）：

```bash
npm run migrate-legacy -w calligraphy -- --from ./storage --login 你的账号
```

按 id 或文件名取作业、照片时，页面用 `lib/auth.ts` 的 `requireAssignment()`，接口用 `lib/http.ts` 的 `apiAssignment()`，它们会确认数据属于当前账户。不要直接用网址里的 id 查库。

## 代码

```
lib/dims.ts      17 个评价维度、评分标准、孩子看的提示、专项练习用字
lib/chars.ts     字库、各年级识字量、某个字适合练什么
lib/profile.ts   薄弱项：旧成绩每次打七折
lib/compose.ts   出题：摸底、约 60% 薄弱项 / 20% 复习 / 20% 新字
lib/words.ts     给字配词、读家长填的字
lib/sheet.ts     字帖版式，PDF 和 SVG 共用
lib/scan.ts      找定位方块、摆正照片、切格子
lib/ai.ts        AI 接口
lib/analyze.ts   批改流程和提示词
lib/repo.ts      数据库读写、家长改分与修正日志
data/chars.json  字库，由 npm run build:chars 从 data/source 生成
data/words.json  两字词和拼音，由 npm run build:words 生成
data/pen.json    拼音字母和数字的字形，由 scripts/build-pen.ts 生成
```

## 数据来源

- 课标基本字表和常用字表、独体字表：<https://github.com/zispace/hanzi-chars>
- 范字和笔顺：[hanzi-writer-data](https://github.com/chanind/hanzi-writer-data)（文鼎公众授权）
- 字帖上的拼音和数字：[霞鹜文楷 GB](https://github.com/lxgw/LxgwWenkaiGB)（SIL OFL 1.1），取自 npm 包 `lxgw-wenkai-gb-web`
- 词语：《义务教育常用词表（草案）》，取自 <https://github.com/zispace/hanzi-words-cycb>
- 笔画名称、部首、结构：[cnchar](https://github.com/theajack/cnchar)，个别缺漏在 `scripts/build-chars.ts` 里人工补齐
- 字频：Jun Da 现代汉语字频表，取自 npm 包 `hanzi`
