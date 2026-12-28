# 聪明岛

给一年级孩子的闯关学习小游戏，第一个游戏是数独。纯网页，不用安装，不联网，没有广告。

## 怎么打开

**在电脑上**：双击 `index.html`。

**在平板或手机上**：连上家里的 Wi-Fi，用浏览器打开 <http://192.168.3.99/island/>。

网页放在 NAS 的 `/volume1/web/island`，由群晖 Web Station 提供。改完代码后运行下面的命令更新：

```bash
./deploy-nas.sh
```

单机版的进度存在当前浏览器里，换设备、换打开方式都会从头开始。可以在「家长入口」里备份，再到新的地方恢复。

## 门户（建设中）

仓库里还有一个带账户的门户 `portal/` 和书法应用 `calligraphy/`，规划见 [tasks/architecture-portal.md](tasks/architecture-portal.md)。需要 Node.js 24：

```bash
npm install && npm run build && npm start
```

然后打开 <http://localhost:3200>。注册要填邀请码，用下面的命令查看（第一次会自动生成，存在 `storage/invite-code`）：

```bash
npm run invite
```

家长忘记密码时，在服务器上运行，会给出一个临时密码：

```bash
npm run reset-password -- 家长的账号
```

登录后，数独的进度、积分和伙伴跟着孩子走，换设备也一样。单机版（双击或 NAS）的进度不会自动进到账户里：先在单机版的「家长入口」点「备份进度」，再到门户的家长中心，打开孩子，导入这个文件。

家长可以在家长中心下载数据、删除孩子或整个账户。删除后 30 天内能恢复：孩子在家长中心恢复，账户在服务器上恢复：

```bash
npm run restore-account -- 家长的账号
```

### 发布到服务器

门户在 <https://island.token1024.cn>。先提交改动，再运行（在本机构建，服务器上用 Docker 运行；新版本起不来会自动退回上一版）：

```bash
ISLAND_SSH="ssh -i 密钥文件 用户@服务器" ./deploy/deploy.sh
```

- 服务器目录是 `/opt/smart-island`：`storage/` 是数据，`.env` 是配置。改了 `.env` 要重新发布才生效。
- 在服务器上运行管理命令，前面加 `docker exec smart-island-web-1`，例如查看邀请码：`docker exec smart-island-web-1 node tools/account.mts invite`。
- nginx 配置在 [deploy/nginx.conf](deploy/nginx.conf)，改了要手动复制到服务器的 `/etc/nginx/sites-available/smart-island`。证书由 certbot 自动续期。

### 备份和清理

`npm start` 运行期间，每天自动备份一次，留最近 7 天，并彻底清除删除满 30 天的数据。备份在 `storage/backup/日期_时间/`，里面是 `data.db` 和 `photos/`。它和原数据在同一块硬盘上，硬盘坏了会一起丢，建议在 `portal/.env.local` 里用 `BACKUP_DIR` 换到另一块硬盘。也可以手动运行：

```bash
npm run backup
```

```bash
npm run cleanup
```

从备份恢复：

1. 停掉网站，把现在的 `storage/` 改名留着。
2. 新建 `storage/`，把那份备份里的 `data.db` 和 `photos/` 复制进去。
3. 把旧目录里的 `invite-code` 和 `guest-secret` 也复制过来，邀请码和试玩时间就不变。
4. 启动网站。备份之后才删除的孩子和账户会重新出现，要再删一次。

账户、孩子档案、数独进度、书法作业和照片都在 `storage/`，不会提交到 git。可以改的配置见 [portal/.env.example](portal/.env.example)。下面讲的都是单机版数独，不需要这些。

## 孩子会学到什么

| 世界 | 棋盘 | 技巧（孩子的叫法） | 正式名称 |
| --- | --- | --- | --- |
| 数字小镇 | 4×4 | 最后一格 | 唯一空格 |
| 激光森林 | 4×4 | 数字激光 | 宫内排除法 |
| 侦探海湾 | 4×4 | 小侦探 | 唯一余数法 |
| 六宫雪山 | 6×6 | 前面的本领，加上看一整排的激光 | 行列排除法 |
| 九宫星空 | 9×9 | 综合运用 | 综合 |

每招都是「看演示 → 单独练 → 用到整题里」。题目现场生成，每次都不一样；只用学过的技巧就能解开，不需要猜。

## 积分规则

- 自己答对 10 分，看过提示再答对 5 分；用上激光或侦探多 5 分；每连对 5 次多 10 分。
- 过关 20 分，每颗星 10 分；第一次过关多 50 分，守关大题多 100 分；今日一题多 50 分。
- 填错和看提示都不扣分，只影响星星。做完至少有一颗星。
- 自由练习里，和上一次答对的间隔够短（轻松 5 秒、普通 8 秒、挑战 12 秒，在 `levels.js` 的 `BURST` 里改），就会触发 2、3、4、5 连击的动画和播报。棋盘下方的倒计时条显示还剩几秒。连击只是好玩，不另外加分；填错或看提示会断开。
- 积分只增不减，攒够了会来新伙伴。

## 文件说明

```
index.html               入口，所有脚本在这里引入
core/                    平台：存档、声音、伙伴、首页、家长页、过关弹窗
games/sudoku/engine.js   出题和解题
games/sudoku/analysis.js 做题策略分析
games/sudoku/levels.js   关卡表，调难度、加关卡改这里
games/sudoku/game.js     数独界面和讲解
games/sudoku/lines.js    数独的全部台词
audio/                   台词录音（自动生成，不要手改）
tools/make-voice.sh      改了台词后，用它补录
core/remote.js           门户里登录后的存档，单机版不会加载
shared/                  伙伴和设计变量，和门户共用；加伙伴改 buddies.js
tests/                   出题、录音和伙伴测试：node --test tests/*.test.js
```

## 计时和策略分析

- 自由练习会显示用时，并记下每一档不看提示的最快纪录。切到别的页面时暂停。闯关不显示时间，只给家长看。
- 做完一道整题，会说一句夸奖和一条小妙招。有值得改进的地方时，可以点「看小妙招」回到那一步看讲解。
- 家长页有最近 10 题的策略记录：先易后难的比例、有没有看漏或猜、哪一步想得最久。结论是根据填数顺序和时间推测的，仅供参考。

## 语音

台词提前用微软在线语音录好（伙伴用「晓伊」，连击播报用「云健」），播放时不需要外网。没录过的话会自动改用设备自带语音。

改了台词，或想换声音时运行（需要联网和 `uv`），然后重新发布：

```bash
./tools/make-voice.sh
```

换成更温柔的「晓晓」：

```bash
./tools/make-voice.sh zh-CN-XiaoxiaoNeural
```

## 怎么加一个新游戏

1. 新建 `games/名字/game.js`，参考下面的最小例子。
2. 在 `index.html` 的「游戏」部分加一行 `<script src="games/名字/game.js"></script>`。

首页会自动出现它的入口，积分、伙伴、朗读、过关弹窗都直接共用。

```js
Island.registerGame({
  id: 'add', name: '加法', color: '#FF9F5A',
  art: () => Island.ui.h('b', { style: 'font-size:64px' }, '1+1'),
  summary: data => `答对过 ${data.right || 0} 题`,
  // 可选：lines() 返回会朗读的固定台词，录音工具会一起录
  // 可选：report(data) 返回一个元素，会显示在家长页
  mount(root, api) {
    const { h } = Island.ui;
    const a = 1 + Math.floor(Math.random() * 5), b = 1 + Math.floor(Math.random() * 4);
    const answer = n => {
      if (n !== a + b) { Island.sfx('wrong'); Island.say('再数一数'); return; }
      api.data.right = (api.data.right || 0) + 1; // api.data 是这个游戏自己的存档
      api.save();
      Island.addPoints(10);
      Island.finish({ title: '答对啦！', points: 10, actions: [
        { label: '再来一题', main: true, run: Island.refresh },
        { label: '回首页', run: () => Island.go('') },
      ] });
    };
    root.append(api.topbar('加法', ''), h('main.page', null,
      h('h2', null, `${a} + ${b} = ?`),
      h('div', null, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => h('button.btn.plain', { onclick: () => answer(n) }, n)))));
    api.setPlaying(true); // 开始计入练习时间
    Island.say(`${a} 加 ${b} 等于几？`);
    // 需要的话，返回一个函数，离开页面时会调用它做清理
  },
});
```
