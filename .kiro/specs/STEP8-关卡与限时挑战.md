# STEP8-关卡模式与限时挑战
> **冻结版说明（2026-12-04）：** 本文是当时的需求记录。冻结版战场是按地图设计的 3D 战场（STEP13 重做），关卡共 20 关、其中 7 关限时，现行数值以 STEP14 §2.3.0 为准。关卡的赚币／服务／合成目标已于 2026-12-03 删除，过关只看守住波次与剩余 HP。

## 背景
当前游戏只有无尽模式（Endless）：合并、接单、赚钱、解锁，没有关卡目标和通关，玩法单调。本步新增两个模式：关卡模式（Levels，20 关）和限时挑战（Blitz 90 秒）。无尽模式保留不变，作为第三个模式。这是交稿前最后一个大玩法，之后只做打磨和提交。

## 模式选择
- 打开游戏先出现模式选择界面（3 张卡）：无尽模式 Endless / 关卡模式 Levels / 限时挑战 Blitz 90s。
- 无尽模式的卡上如果已有存档，显示“继续 Continue”。
- 每个模式进入各自的棋盘；棋盘界面加返回按钮，回到模式选择。
- 语言：所有新文案默认英文，沿用现有的 game-copy.js 语言系统，中/EN 切换同样适用。

## 关卡模式（Levels）
- 20 关，关卡表 LEVELS 写在代码里一个数组，方便调难度。
- 关卡选择界面：20 个关卡按钮网格，显示星级（0–3 星），未解锁的关显示锁，只能按顺序解锁（通关第 N 关解锁第 N+1 关）。
- 每关目标（三选一或组合），写在 LEVELS 表里：
  - 赚金币：关卡内通过合并+服务客人赚够 X 金币
  - 服务客人：服务 N 位客人
  - 合成目标：做出 M 个 T 级物品（如 2 个 4 级幽灵饼干）
- 限制：每关限步数（放一个托盘物品到棋盘算 1 步，如 20/25/30 步）或限时（部分关卡 90/120 秒）。关卡开始前显示目标卡：目标 + 步数/时间。
- 星级：1 星 = 完成目标；2 星 = 完成且剩余步数/时间 ≥ 30%；3 星 = 完成且剩余 ≥ 60%。按剩余比例算，简单明确。
- 胜利界面：星星动画 + 本关星级 + 奖励金币（计入主钱包）+ 下一关按钮 + 重玩按钮。
- 失败界面：步数/时间用完未完成目标 → 提示 + 重试按钮。失败不扣任何东西，可无限重试。
- 存档：localStorage 增加 levels 字段 {unlocked: N, stars: {level: stars}}，旧存档默认 {unlocked: 1, stars: {}}；blitzBest 字段存限时最高分，旧存档默认 0。
- 关卡内棋盘：沿用当时的方格棋盘，复用现有合并/托盘/幽灵客人系统；幽灵客人照常出现（服务客人算进度）；夜袭、法令、VIP 不进关卡（保持关卡简单纯粹）；道具暂不做。
- 关卡内不消耗主钱包金币、不扣解锁格子进度；商店/货架/离线收益只在无尽模式里。
- 难度曲线（20 关示例，可微调）：
  - 1–5 关：教学向，赚 100–300 金币，25–30 步
  - 6–10 关：服务 5–8 位客人，或做出 1–2 个 3–4 级物品，25 步
  - 11–15 关：赚 500–800 金币 / 做出 4–5 级物品，限时 120 秒或 25 步
  - 16–20 关：组合目标（赚 800 金币 + 服务 8 位客人 / 做出 2 个 5 级物品），20–25 步或 90 秒

## 限时挑战（Blitz 90 秒）
- 独立模式：90 秒倒计时，全新棋盘开局（起始物品同无尽模式）。
- 计分：合并得分 = 合并金币 × 10 分；服务客人得分 = 订单奖励 × 10 分；连锁加分：3 秒内连续合并，每次连锁倍率 +1（×2、×3……），连锁条显示当前倍率和剩余时间。
- 计时条 + 大号倒计时显示；最后 10 秒变红 + 滴答提示。
- 结束界面：总分 + 本地最高分（localStorage blitzBest，破纪录时显示 NEW BEST!）+ 再来一局 + 返回模式选择。
- 限时模式里：无商店/货架/解锁格子/夜袭/法令/VIP；幽灵客人照常出现（服务得分）；托盘和合并规则与无尽模式相同。

## 实现规则
- 只改 game.js / index.html / style.css，可新增 levels.js（关卡表）；复用现有棋盘、合并、托盘、幽灵客人、存档、语言系统，不要重写。
- 存档向后兼容：旧存档没有 levels/blitzBest 字段时默认补上，不丢现有进度；无尽模式玩法和数值不变。
- 不要动 vendor/、.kiro/、README、ASSETS-CREDITS.md。
- 做完先 node --check，再浏览器实测：通关第 1 关（看到星级和解锁第 2 关）、故意失败一关（看到重试）、打满 90 秒限时（看到分数和最高分）、无尽模式照常能玩；控制台 0 报错；320px 和 375px 窄屏棋盘一屏显示；然后 git add/commit/push，汇报。

## English implementation prompt
Implement Step 8 per STEP8-关卡模式与限时挑战.md: add Levels mode (20 levels with goals, move/time limits, 1-3 stars, sequential unlock, saved progress) and Blitz 90s timed mode (score, combos, local best), keep Endless mode unchanged, add a mode-select screen. Reuse existing board/merge/tray/ghost/save/i18n systems. Default English, 中/EN toggle covers all new strings. Backward-compatible saves. Verify node --check + browser playtest (win level 1, fail a level, full 90s blitz, endless still works, console 0 errors, 320/375px fit), then commit + push and report.
