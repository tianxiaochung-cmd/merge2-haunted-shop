# Step 6 新增玩法：贵宾顾客 + 领主法令 + 夜袭波次

对应需求文档 §14（3D）+ §15（五步实操）之后的新增步骤。只改 game.js / index.html / style.css，不动 vendor/。

## 16.1 贵宾顾客 (VIP Ghost)

- 生成：每第 5 个新幽灵顾客有 25% 概率为贵宾；同一时间最多 1 个贵宾。
- 外观：金色边框 + 👑 皇冠 + 金色光晕，名字前加"贵宾"。
- 点单：3–5 级物品（普通顾客是 1–4 级）。
- 倒计时 45 秒，超时未服务则飘走（不扣分，只消失）。
- 奖励：订单奖励 ×2.5（向下取整）；服务成功金色粒子大爆发 + toast"贵宾满意！"。
- 贵宾占用 3 个顾客位之一；普通顾客逻辑不变。

## 16.2 领主法令 (Daily Decree)

- 每次新开一局（或每天首次打开）弹出三选一法令卡；已有存档且当日已选过则不弹。
- 三个选项（每次从以下随机抽三个不同的）：
  - A. 丰收令：货架收益 +25%
  - B. 厚待令：订单奖励 +20%
  - C. 开拓令：解锁格子 / 扩货架费用 -30%
  - D. 急行令（备选）：新幽灵出现间隔 -20%
- 本局内有效，存入 localStorage（saveGame 增加 decree 字段；老存档无此字段时默认无）。
- UI：标题栏旁小徽章显示当前法令，点击可查看说明。

## 16.3 夜袭波次 (Night Raid)

- 触发：开局后第 120 秒第一次夜袭，之后每 150 秒一次；夜袭前 5 秒全屏提示"🌙 夜袭来临！捣蛋鬼要来了！" + 红色边框警示。
- 来袭：3–5 只捣蛋鬼（红色小鬼）从顶部入场，缓慢走向商店；HP 按波次递增：第 n 波 HP = 1 + floor((n-1)/3)，上限 3。
- 防御：把棋盘物品拖到捣蛋鬼身上（或点物品再点捣蛋鬼，与服务顾客的操作一致）：
  - 物品等级 ≥ 捣蛋鬼 HP → 直接击退（物品消耗）
  - 物品等级 < HP → 捣蛋鬼扣 1 HP（物品消耗）
- 惩罚：捣蛋鬼走到商店门口偷走 20 金币（不低于 0）并消失。
- 胜利：全部击退或偷完后结算：奖励 50 + 10×击退数 金币，toast"守住了商店！"。
- 视觉：夜袭期间紫色暗幕 + 红色警示光；捣蛋鬼走路动画。
- 存档：夜袭进行状态不存盘（重载后计时器重置）；波次计数 raidWave 存入存档。

## 16.4 实现要求

- 只改 game.js / index.html / style.css，不动 vendor/。
- 复用现有拖放 / 点击交互（serveGhost 的模式）。
- save/load 兼容老存档（无 decree / raidWave 字段时用默认值）。
- 验证：node --check；浏览器实测贵宾服务、法令三选一、完整一波夜袭，console 0 error。
- 完成后 git add -A && git commit && git push（凭据已保存，不用再输 token）。

## 16.5 给 Kiro 的英文提示（复制到 Kiro 聊天框）

Step 6 — add three features to the haunted shop game (only edit game.js, index.html, style.css): (1) VIP ghost customers: 25% chance that every 5th new customer is VIP, max 1 at a time; golden frame + crown + glow, name prefixed VIP; orders tier 3-5 items; 45s countdown, leaves on timeout with no penalty; reward x2.5 rounded down; gold particle burst + toast on serve. (2) Daily decree: at the start of a new game (or first open of the day) show 3 buff cards, player picks 1 — Harvest (+25% shelf earnings), Hospitality (+20% order rewards), Expansion (-30% unlock/expand costs); persist the choice in the save file, show a badge in the header; old saves without the field default to none. (3) Night raid waves: first raid at 120s after start, then every 150s; 5s warning banner "Night raid incoming!"; 3-5 red imps enter from the top and walk toward the shop, HP = 1 + floor((wave-1)/3) capped at 3; drag a board item onto an imp to attack (item tier >= imp HP defeats it, else -1 HP, item consumed); an imp reaching the shop steals 20 coins (floor 0) and leaves; clearing the wave pays 50 + 10 per imp defeated with a toast. Reuse the existing drag/click interaction from serveGhost. Keep save/load backward compatible. Verify with node --check and a browser playtest (VIP serve, decree pick, one full raid, console 0 errors), then git add/commit/push.
