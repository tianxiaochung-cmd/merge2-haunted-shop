# Merge-2 Haunted Shop —— 完整游戏需求文档

> 项目：Kiroween Hackathon · Costume Contest（A 版）
> 提交截止：**2026 年 12 月 4 日 14:00 美西时间 = 12 月 5 日 06:00 北京时间**
> 仓库（已建好，公开）：https://github.com/tianxiaochung-cmd/merge2-haunted-shop
> 账号：tianxiaochung-cmd · 主分支 main · 根目录已有 `/.kiro/README.md`
> 当前进度：第一版可玩棋盘已在本地搭好（`~/workspace/kiroween-merge2-haunted-shop/`），棋盘 + 鬼顾客订单已能玩；商店 + 离线收益还是占位，下一步按本文档补齐。
> 兑换码：4000 Kiro 积分申请已提交（2026-11-29 15:26），审核约 48 个工作小时，12 月 4 日前兑换，积分 12 月 31 日过期。**不要等积分再开工**，先用 Kiro 免费额度（每月 50 个）搭，积分到了再补。

---

## 1. 一句话说清游戏

玩家在 6×6 棋盘上合成万圣节商品，合成出的高级货上架到一家闹鬼小店；小店离线也能赚钱，赚到的金币再买更多合成次数。先交**网页可玩 demo**，再移植微信小游戏。

英文原版（申请表上已按此提交，改动要和它保持一致）：

> Category: Costume Contest. I will build a new merge-2 shop game with Kiro: players merge items on a grid to stock a small Halloween shop, and the shop's offline earnings feed back into more merging. The whole game gets a polished, spooky shopkeeper theme — a haunted storefront, ghost customers, and a night-market UI — built as a playable web demo first, then ported to the WeChat mini-game runtime.

## 2. 目标玩家与体验

- 轻度休闲玩家，碎片时间，手机为主、电脑也能玩。
- 感觉要“可爱又吓人”，不血腥、不恐怖：南瓜、幽灵、蝙蝠、夜市灯光。
- 上手 30 秒：放货 → 合成 → 交单赚钱，不用看教程也能玩。
- 有“再玩一局”的钩子：下一级货是什么、鬼顾客要什么、离线回来能收多少钱。

## 3. 核心循环

```
放货（点空格） → 合成两个相同货（升级） → 高级货交单给鬼顾客 / 上架小店
        ↑                                              ↓
        └────────── 金币买更多货 / 解锁格子 / 扩货架 ←── 小店赚钱（含离线收益）
```

- 短循环（几十秒）：放货、合成、交单、收金币。
- 中循环（几分钟）：攒金币解锁新格子 / 新货架，合出更高级的货。
- 长循环（下次打开）：离线收益结算，回来收钱，继续合。

## 4. 棋盘玩法（已实现，第一版验收标准）

| 项目 | 要求 |
|---|---|
| 棋盘 | 6×6，共 36 格 |
| 放货 | 点任意空格，把底部托盘里发光的“Place next”货放上去；放完托盘自动补下一个 |
| 合成 | 点一个货，再点一个**相同等级**的货，合成高一级；或直接拖拽一个货到相同货上 |
| 点选 | 点一下选中（金框高亮），再点一下取消选中；选中不同货则切换选中 |
| 托盘 | 显示当前可放的货 + 下一个货；生成权重：1 级 55%、2 级 33%、3 级 12% |
| 开局 | 棋盘预置 3 个货（两个 1 级蜡烛 + 一个 2 级南瓜），第一次合成点一下就行 |
| 满盘 | 棋盘满且没有任何可合成对子 → 游戏结束弹窗，显示最终分数/金币，有“再玩一次”按钮；满盘但还能合成 → 不结束 |
| 操作 | 鼠标 + 触屏都要能玩（pointer 事件，点选 + 拖拽两套操作） |
| 反馈 | 合成时有弹出动画 + 飘“+金币”数字 + 一句提示；交单成功、给错货都要有提示 |

## 5. 合成链（8 级，固定不变）

| 级别 | 货 | 图标 | 合成得金币 | 交单奖励 |
|---|---|---|---|---|
| 1 | 蜡烛 Candle | 🕯️ | 10 | 15 |
| 2 | 南瓜 Pumpkin | 🎃 | 20 | 30 |
| 3 | 蝙蝠糖 Bat Candy | 🦇 | 40 | 60 |
| 4 | 幽灵饼干 Ghost Cookie | 👻 | 80 | 120 |
| 5 | 女巫药水 Witch Potion | 🧪 | 160 | 240 |
| 6 | 闹鬼灯笼 Haunted Lantern | 🏮 | 320 | 480 |
| 7 | 骷髅蛋糕 Skull Cake | 💀 | 640 | 960 |
| 8 | 金南瓜 Golden Jack-o'-lantern | 🌟 | —（顶级，不可再合） | 1500 |

- 规则：只有**同级**才能合，合完变高一级，两个原货消失、只剩一个高级货（等于腾出一个格子）。
- 8 级是顶级，两个 8 级点在一起要提示“已经是顶级了，不能再合”，不要悄悄没反应。

## 6. 鬼顾客订单系统（已实现）

- 顶部常驻 **3 个鬼顾客**，每个顾客要一件指定等级的货，奖励金币直接标在订单上。
- 顾客只点 **1–4 级**的货（新手订单一定能做出来），要货等级随机：1 级 40%、2 级 30%、3 级 20%、4 级 10%。
- 交单：点棋盘上的货，再点鬼顾客；或把货拖到鬼顾客身上。货从棋盘消失，金币到账。
- 给错货：不扣货，只提示“他要的是 XX，不是 XX”。
- 交完单：该顾客变“等待中”（虚线框），约 0.9 秒后一个新鬼魂飘进来，带新订单。
- 每个鬼魂有名字（Boo、Casper Jr.、Mimi、Wisp、Spooky、Luna、Pip、Nox，随机取），鬼魂图标上下浮动。

## 7. 商店 + 离线收益（下一步要做的核心，别只做个面板）

### 7.1 货架

- 小店有货架格（初始 4 格），合成出的货可以**上架**：点货 → 点“上架”按钮（或拖到货架区），货离开棋盘、进入货架。
- 货架上的货按等级持续赚钱：每分钟收益 = 该货交单奖励的约 1/10（例如 1 级蜡烛每分钟约 1.5 金币，4 级幽灵饼干约 12 金币/分钟），具体数值做成一个可调常量表，方便调平衡。
- 点货架上的货可下架回棋盘（有空格才行）；点“收钱”按钮收走货架已攒的金币，金币数字飘一下。

### 7.2 离线收益

- 离开即开始计时：用 `localStorage` 存最后离开时间戳，下次打开按离线时长结算。
- 离线收益 = 货架每分钟总收益 × 离线分钟数，**上限 8 小时**，超过按 8 小时算。
- 回来先弹结算窗：“你离开了 X 小时 X 分，小店赚了 N 金币”，点“收下”到账；货架是空的就不弹。
- 离线期间不产新货、不合新单，只算钱。

### 7.3 金币花在哪（必须形成闭环）

| 花费 | 价格建议 | 作用 |
|---|---|---|
| 买一个货 | 10 金币起，随购买次数缓慢上涨 | 直接放进托盘/棋盘空格，缺一级货时救急 |
| 解锁棋盘格 | 第 1 批 50 金币，之后翻倍 | 被锁的格子（初始锁 6 格）解锁后才能放货 |
| 扩货架 | 100 金币起，之后翻倍 | 货架 +2 格，上限 12 格 |
| 刷新顾客订单 | 免费，每单 5 分钟后自动换；立即刷新 5 金币 | 想要的货一时合不出来时换单 |

- 初始经济：开局金币 0，靠合成（10–80 金币/次）和交单（15–120 金币/单）起步，10 分钟内必须能买得起第一次“买货”或“解锁格子”，否则经济太紧。

## 8. 视觉与声音

- 主色：深紫夜空 `#1a1033` + 南瓜橙 `#ff8c1a` + 金色 `#ffd700`；卡片深紫 `#2c1c55`，边框 `#4b3480`。
- 每一级货一个专属底色（1 级米黄、2 级橙、3 级紫、4 级浅蓝、5 级绿、6 级红、7 级深灰、8 级金橙渐变），一眼能分清等级。
- 元素：南瓜灯、幽灵、蝙蝠、蜘蛛网、夜市灯串、闹鬼店面招牌；字体用系统字体，**不要外链字体和 CDN**，离线也能打开。
- 音效（可做可不做，排期最后）：合成“叮”、交单“金币哗啦”、放货轻“啪”，加一个静音开关；不要自动播放音乐。
- 手机优先：棋盘在小屏上不能溢出，按钮够大，字体不小于 11px；电脑上居中，最大宽 480px。

## 9. 技术要求（给 Kiro 的硬性约束）

- **单页静态网页**：`index.html` + `style.css` + `game.js`，无后端、无登录、无数据库。
- 零构建步骤：不用 npm、不打包、不引用任何外部链接（`http` 出现次数为 0），双击 `index.html` 就能玩。
- 存档用浏览器 `localStorage`：金币、分数、棋盘、货架、离线时间戳；加“重新开始”按钮清档。
- 代码放公开仓库根目录，保留 `/.kiro` 文件夹；`README.md` 写清怎么玩、怎么本地打开。
- 部署：仓库开 **GitHub Pages**（Settings → Pages → Deploy from branch main /root），拿到公开可玩链接，Devpost 提交时填这个链接 + 仓库链接。
- 浏览器兼容：Chrome / Safari / 微信内置浏览器都要能打开，触屏点选必须好用。

## 10. 灵感来源（YouTube 上找的，照着抄玩法，不抄美术和名字）

- **Merge Magnat**：同店合成升级成高级店，越高级赚越多，飘金币点一下收钱，赚钱扩格子 → 对应我们的货架升级 + 收钱。
- **Gossip Harbor / Merge Mansion**：订单驱动合成，顾客点单、交货拿金币、进度条推进 → 对应鬼顾客订单系统。
- **Halloween Monsters Merge**：合成爆分、金币四溅、墓碑任务不断换 → 合成反馈要“炸”一点，数字飘起来。
- **Haunted Merge**：合成解锁诡异场景和剧情 → 可选：合出 5 级以上第一次时弹一句店主台词（例如“这盏灯笼……它自己亮了。”），增加味道，不做剧情系统。
- **My Little Cafe Nightmare / Pawn Shift**：闹鬼咖啡馆、夜班当铺，幽灵顾客 + 灵魂币，买低卖高 → 夜市小店氛围和“鬼顾客付灵魂币”的调性。

## 11. 验收标准（交之前逐条打勾）

- [ ] 双击 `index.html` 能打开，棋盘、顾客、托盘、金币都显示正常，手机和电脑都不溢出。
- [ ] 放货、合成、交单、买货、解锁格子、扩货架，每条链路亲自点一遍都通。
- [ ] 两个同级货合成必变高一级，金币和分数都涨；两个 8 级点一起有顶级提示。
- [ ] 给鬼顾客错货不扣货，只提示；交对货金币到账，新顾客 1 秒内飘进来。
- [ ] 关掉页面等 5 分钟再打开，离线结算窗弹出，金额 = 货架收益 × 5 分钟（不超过 8 小时上限）。
- [ ] 刷新页面后金币、棋盘、货架都在（localStorage 生效）；点“重新开始”清档后回到开局。
- [ ] 棋盘满且无对子可合 → 游戏结束弹窗；满盘但有对子 → 不结束。
- [ ] 仓库是公开的，根目录有 `/.kiro`，GitHub Pages 链接能打开并能玩。
- [ ] Devpost 提交页：标题、描述（用第 1 节英文原版）、仓库链接、Pages 可玩链接都填好，12 月 4 日 14:00 美西时间前提交。

## 12. 排期（12 月 5 日 06:00 北京时间截止）

| 日期 | 任务 |
|---|---|
| 11 月 29 日晚 | 仓库 + 棋盘可玩（已完成） |
| 11 月 30 日 | 商店货架 + 金币花费（买货 / 解锁格子 / 扩货架） |
| 12 月 1 日 | 离线收益 + 存档（localStorage） |
| 12 月 2 日 | 主题皮肤 + 音效开关 + 店主台词 |
| 12 月 3 日 | 全流程试玩，修 bug，调数值，冻结功能只修 bug |
| 12 月 4 日 | 白天最后检查，GitHub Pages 确认能玩，美西时间 14:00 前在 Devpost 提交 |

## 13. 直接给 Kiro 的提示词（复制即用）

> Build a playable web demo of a merge-2 shop game in a public GitHub repo (already created at https://github.com/tianxiaochung-cmd/merge2-haunted-shop, keep the /.kiro folder at the root).
>
> Core loop: 6x6 grid. Tap an empty cell to place the tray item. Tap two identical items (or drag one onto the other) to merge into the next tier. 8-tier chain: Candle 🕯️ → Pumpkin 🎃 → Bat Candy 🦇 → Ghost Cookie 👻 → Witch Potion 🧪 → Haunted Lantern 🏮 → Skull Cake 💀 → Golden Jack-o'-lantern 🌟 (top tier, cannot merge further). Merging pays coins: 10/20/40/80/160/320/640.
>
> Ghost customers: 3 at the top, each orders a tier 1-4 item with a coin reward shown (15/30/60/120). Tap an item then tap the ghost (or drag the item to the ghost) to serve them; a new ghost arrives ~0.9s later. Wrong item: show a toast, do not remove the item.
>
> Shop + offline earnings: merged goods can be shelved (4 shelf slots to start). Shelved goods earn coins per minute (about 1/10 of their order reward per minute). Coins buy new items, unlock locked board cells, and expand shelf slots. Save everything in localStorage, including a last-seen timestamp; on return, show an offline-earnings popup capped at 8 hours.
>
> Theme: haunted storefront, ghost customers, night-market UI. Dark purple (#1a1033) + pumpkin orange (#ff8c1a) + gold (#ffd700), one distinct tile colour per tier, system fonts and emoji only, no external fonts or CDN, no backend, no login. Single-page app: index.html + style.css + game.js, no build step, must work by double-clicking index.html and on mobile touch.
>
> Board-full with no mergeable pair = game over overlay with Restart. Keep the existing board and customer code working; add the shop, offline earnings, spending and saving on top of it. Then enable GitHub Pages so the demo is playable at a public URL.

---

*文档版本：2026-11-29 晚 · 按 A 版（Costume Contest）写 · 仓库与第一版棋盘已就绪，Kiro 从第 7 节商店开始接着做。*

---

## 14. 3D 重做要求（2026-11-29 晚，老大新指示：从头做）

第一版 2D 棋盘推倒重做，UI 要美观有趣、动效精美、3D 效果，**使用 Three.js**。

### 14.1 渲染与技术

- **Three.js** 做 3D 渲染（r160 或更新，用本地 `vendor/three.min.js`，不要只依赖 CDN；CDN 挂了页面就白屏）。
- WebGL 不可用时自动降级到 2D 棋盘（Canvas 画），不能白屏。
- 场景：深紫夜空背景 + 雾效，棋盘是 6×6 的 3D 地砖，带柔和阴影；每个货是 3D 立体块（圆角盒子 + 贴图 emoji/造型），不同等级不同颜色和高度（等级越高块越高、越亮）。
- 相机：轻微俯视 + 透视，可随鼠标/手指轻微视差摆动；手机上默认视角要能看到整盘。
- 灯光：暖色主光 + 紫色环境光 + 南瓜橙点光源，营造夜市氛围。

### 14.2 动效（必须有的）

- 放货：货块从托盘“掉”进格子，带弹跳落地（scale 回弹）。
- 合成：两个货块飞向中间、合体放大发光、爆一圈金色粒子 + 飘“+金币”。
- 交单：货块飞向鬼顾客，鬼魂接住后开心地上下跳一下，金币粒子飞向金币计数。
- 鬼顾客：全程上下漂浮、左右轻晃；新鬼魂从屏幕边缘飘进来。
- 待机：棋盘上的货轻微呼吸浮动；可合成的对子有微光提示。
- 金币、按钮、弹窗：全部带缓动（ease-out），不要生硬跳变。

### 14.3 UI

- 玻璃拟态面板 + 圆角 + 柔和阴影，标题用发光字；金币/分数做成顶部仪表盘样式。
- 托盘、顾客、货架都做成立体卡片，选中状态有金色光圈 + 抬起效果。
- 配色不变：深紫 `#1a1033` + 南瓜橙 `#ff8c1a` + 金色 `#ffd700`。
- 性能：粒子数量封顶，低端手机也要能流畅玩；提供“减动效”开关。

### 14.4 给 Kiro 的补充提示词（追加到第 13 节后面）

> Rebuild the game from scratch in 3D with Three.js (r160+, bundle three.min.js locally under vendor/, no CDN-only dependency). 6x6 board as 3D tiles with soft shadows; each item is a 3D rounded block whose height and glow grow with its tier; camera slightly tilted with subtle parallax on pointer move. Animate everything with easing: items drop in with a bounce, merges fly together, burst gold particles and float "+coins", served items fly to the ghost customer who hops happily, ghosts float and drift, new ghosts float in from the side. UI: glassmorphism panels, rounded corners, glowing title, gold selection ring. Fall back to a 2D canvas board if WebGL is unavailable. Keep all gameplay from sections 4–7 (merge chain, ghost orders, shop + offline earnings, localStorage saves).

*3D 版排期顺延一天：11 月 30 日出 3D 棋盘可玩版，12 月 1 日商店 + 离线收益，12 月 2 日主题 + 音效，12 月 3 日试玩冻结，12 月 4 日提交。*

---

## 15. Kiro 实操指南（给老大：照着做，Kiro 一步步搭）

### 15.1 开始之前（Mac 上，5 分钟）

1. 把仓库拉到本地（终端里跑一次就行）：
   `git clone https://github.com/tianxiaochung-cmd/merge2-haunted-shop.git`
   如果已经拉过，`cd merge2-haunted-shop && git pull`。
2. 在 Kiro 里打开这个文件夹：File → Open Folder → 选 `merge2-haunted-shop`。
3. 把本文档也放进项目里：把 `merge2-haunted-shop-需求文档.md` 复制到项目根目录，文件名改成 `GAME-REQUIREMENTS.md`，这样 Kiro 随时能读到全文。
4. 确认 Kiro 用的是免费额度（每月 50 个 credits）；4000 积分兑换码到了再换，不等它。

### 15.2 做法：一次只发一个提示词，做完验完再发下一个

不要把整篇文档一次性丢给 Kiro。按下面 5 步发，每步等 Kiro 做完、你点开 `index.html` 能玩了，再发下一步。Kiro 每步做完要让它自己说：改了哪些文件、怎么验证。

**第 1 步 —— 骨架 + 3D 棋盘 + 放货**
> 按 GAME-REQUIREMENTS.md 第 4 节和第 14 节，用 Three.js（r160，下载 three.min.js 放到 vendor/ 本地引用，不要只用 CDN）搭一个单页游戏：index.html + style.css + game.js，无后端、无登录、不用 npm。6×6 的 3D 棋盘，带阴影和灯光，深紫夜空 + 南瓜橙配色。底部托盘显示当前可放的货和下一个货，点空格把货放上去，放完自动补下一个。生成权重：1 级 55%、2 级 33%、3 级 12%。开局预置两个 1 级蜡烛和一个 2 级南瓜。手机和电脑都能打开，棋盘不溢出。做完告诉我改了哪些文件，怎么本地打开验证。

**第 2 步 —— 合成 + 鬼顾客订单**
> 在第 1 步的基础上，按文档第 5、6 节加合成和鬼顾客：点两个相同等级的货（或拖一个到另一个上）合成高一级，8 级链是蜡烛→南瓜→蝙蝠糖→幽灵饼干→女巫药水→闹鬼灯笼→骷髅蛋糕→金南瓜，合成金币 10/20/40/80/160/320/640，8 级不能再合。顶部 3 个鬼顾客，各点一件 1–4 级的货，奖励 15/30/60/120；点货再点鬼魂（或拖过去）交单，给错只提示不扣货，交完 0.9 秒后来新鬼魂。合成要有放大发光 + 金色粒子 + 飘“+金币”，鬼魂要上下漂浮。棋盘满且无对子可合时弹游戏结束 + 再玩一次。

**第 3 步 —— 商店货架 + 金币花费**
> 按文档第 7.1、7.3 节加商店：货架初始 4 格，棋盘上的货可以上架，上架的货每分钟赚钱（约为交单奖励的 1/10，写成可调常量表），点“收钱”收走。金币能买：买一个货（10 金币起）、解锁被锁的棋盘格（初始锁 6 格，第一批 50 金币，之后翻倍）、扩货架（+2 格，100 金币起，之后翻倍）。上架/下架、买货、解锁、扩架每条链路都要能点通。

**第 4 步 —— 离线收益 + 存档**
> 按文档第 7.2 节和第 9 节：localStorage 存金币、分数、棋盘、货架和最后离开时间；下次打开按离线时长结算货架收益，上限 8 小时，弹结算窗“你离开了 X 小时 X 分，小店赚了 N 金币”，点“收下”到账；货架空的不弹。刷新页面后东西都在；加“重新开始”按钮清档。WebGL 不可用时不要白屏，要降级提示。

**第 5 步 —— 打磨 + 上线 + 验收**
> 按文档第 8、10、11 节收尾：玻璃拟态面板、圆角、发光标题、金色选中光圈；待机呼吸浮动、可合成对子微光提示；加静音的音效开关（可做可不做）；减动效开关。跑一遍第 11 节验收清单逐条打勾，全通过后开 GitHub Pages（Settings → Pages → main 分支 /root），确认公开链接能打开能玩。最后在 README 写清怎么玩、怎么本地打开。

### 15.3 验收红线（Kiro 说做完先对这几条）

- 双击 `index.html` 能打开能玩，手机电脑都不溢出。
- 合成、交单、买货、解锁、扩架、上架收钱、离线结算，每条链路都点一遍通。
- 两个 8 级点一起有顶级提示，不会悄悄没反应；给错货不扣货。
- 刷新后金币棋盘货架都在；离线 5 分钟回来结算金额算得对（货架每分钟收益 × 5）。
- 仓库公开，根目录有 `/.kiro`，GitHub Pages 链接能玩。
- 全程不要等 4000 积分，不要改 A 版英文描述（第 1 节），不要动已提交的 Devpost 信息。

### 15.4 出问题时给 Kiro 的话（复制即用）

- 跑不起来：`把报错原文贴出来，先告诉我报错在哪个文件哪一行，再改，不要猜。`
- 效果不对：`不要重写整个文件，只改出问题的那部分，改完告诉我改了哪几行。`
- 卡住了：`先停下，列出你试过的办法和现在卡在哪一步，等我决定。`

*文档版本：2026-11-29 晚 · Kiro 实操版 · 第 15 节是给 Kiro 的分步提示词，按顺序发，一步一验。*
