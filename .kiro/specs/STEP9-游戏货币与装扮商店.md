# STEP9-游戏货币与装扮商店

## 背景
当前奖励只有局内奖励：金币只在无尽模式里花（买物品、解锁格子、扩货架），没有跨模式的通用货币，也没有可解锁的装扮和局内道具。本步新增一套通用货币经济 + 装扮商店 + 局内道具，让三个模式（无尽/关卡/限时）的奖励都沉淀下来。这是交稿前最后一个大系统，之后只做打磨和提交。

## 货币：金币就是通用货币
- 一个钱包，存在 localStorage，所有模式都赚、都花：
  - 无尽模式：合并、服务客人、货架收益、离线收益，以及 Step 12 的塔防金币。
  - 关卡模式：合并、服务客人、塔防金币和通关金币。
  - 限时挑战：合并、服务客人、击杀和波次奖励折成分数；结束时分数按 10:1 换算成金币（1000 分 = 100 金币），战斗奖励不同时发进钱包。破最高分额外奖励 100 金币。
- 三个模式的上供和手动出售都直接进钱包，不计入 Blitz 分数；上供金额封顶和冷却见 STEP12 的「上供」。
- 商店、装扮、道具都用金币买；棋盘解锁格子/扩货架继续用同一个钱包（玩家自己分配）。
- 部分稀有装扮除金币外还要星星，血月红棋盘要求累计 10 星。

## 商店入口
- 模式选择界面加“商店 Shop”按钮；棋盘界面顶部也加商店入口。
- 商店分 5 个标签页：鼠标 Cursor / 棋盘 Board / 怪物 Ghosts / 棋子 Pieces / 道具 Items。
- 每件商品显示价格、拥有状态（已拥有 Owned）、装备状态（已装备 Equipped）；点一下购买，点已拥有的切换装备。装备状态持久化到 localStorage，重启还在。
- 语言：所有新文案默认英文，沿用现有的 game-copy.js 语言系统，中/EN 切换同样适用。

## 商品清单
- 鼠标样式（SVG 光标，切换即时生效）：默认幽灵 0 / 南瓜 200 / 蝙蝠 300 / 女巫帽 500。
- 棋盘样式（换棋盘配色 + 边框 + 背景氛围）：紫夜默认 0 / 血月红 300（需累计 10 星）/ 南瓜金 500 / 幽灵绿 800（需累计 15 星）。
- 怪物装扮（叠加在幽灵客人精灵上的饰品层）：默认 0 / 女巫帽 300 / 皇冠 500 / 南瓜头 800（需累计 20 星）。
- 棋子装扮（8 级棋子的整套皮肤，滤镜/换贴图实现，性能优先）：默认像素 0 / 霓虹发光 500 / 复古 1000（需累计 25 星）。
- 局内道具（金币买，用后消耗，道具栏显示持有数量；购买入口在商店和棋盘内）：
  - 锤子 50：砸掉棋盘上一个格子的物品，不返还金币；不攻击怪物
  - 洗牌 80：重排棋盘上所有非空格子
  - 彩虹棋子 150：万能棋子，可与任意同级物品合并
  - 限时+10 秒 100：只在限时挑战里用
  - 关卡+5 步 100：只在有步数上限的关卡里用
- 上述价格是现行默认值。上供单次最多 25 金币，两次至少相隔 20 秒；高阶棋子主要用于防守或高价订单，不能靠一次上供直接购买道具。

## 实现规则
- 只改 game.js / index.html / style.css，可新增 shop.js（商店数据 + 购买/装备逻辑）和道具相关代码；复用现有棋盘、合并、托盘、幽灵客人、存档、语言系统，不要重写。
- 存档向后兼容：旧存档没有货币/装扮/道具字段时默认补上（金币保留现有值，装扮默认款已拥有并已装备，道具数量 0），不丢现有进度；无尽/关卡/限时三个模式玩法和数值不变。
- 不要动 vendor/、.kiro/、README、ASSETS-CREDITS.md。
- 做完先 node --check，再浏览器实测：买一件装扮并装备（切换后立刻看到变化）、买道具并在棋盘里用一次（锤子/洗牌/彩虹各至少用一次）、刷新后拥有和装备状态还在、限时分数换金币到账、三个模式照常能玩；控制台 0 报错；320px 和 375px 窄屏正常；然后 git add/commit/push，汇报。

## English implementation prompt
Implement Step 9 per STEP9-游戏货币与装扮商店.md: make coins the shared meta currency earned in all three modes (Endless/Levels/Blitz, Blitz score converts 10:1 + 100 bonus for a new best), add a Shop with 5 tabs (Cursor/Board/Ghosts/Pieces/Items), cosmetics (4 cursor styles, 4 board skins, 4 ghost outfits, 3 piece skins; some rare ones also require total stars) and consumable power-ups (hammer 50, shuffle 80, rainbow tile 150, +10s Blitz 100, +5 moves Levels 100), with owned/equipped states persisted. Reuse existing board/merge/tray/ghost/save/i18n systems. Default English, 中/EN toggle covers all new strings. Backward-compatible saves. Verify node --check + browser playtest (buy + equip a cosmetic and see it change, use each power-up once, states survive refresh, Blitz score converts to coins, all modes still work, console 0 errors, 320/375px fit), then commit + push and report.
