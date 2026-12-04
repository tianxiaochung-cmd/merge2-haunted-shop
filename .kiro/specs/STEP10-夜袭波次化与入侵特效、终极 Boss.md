# STEP10-夜袭波次化与入侵特效、终极 Boss

## 背景
本步引入了波次、入侵特效和终极 Boss。Step 12 已将战斗并入统一塔防系统；现行面板、音效和奖励用本页说明，波次和战斗参数以 STEP12 为准。

## 入侵波次化
- 每波分 2–3 批，批间隔 4 秒。战场上显示波次、批次和剩余数量，关卡额外显示总波数。
- 棋子在建造格自动攻击，店主蓄满能量可主动放大招。拖拽打怪已取消，锤子仅能移除棋子。怪物到达终点扣店主生命，不偷金币。
- 每波结算 50 金币 + 每击败一只 10 金币，另有各怪物的击杀奖励；Blitz 的击杀及波次奖励按 1 金币面值 = 10 分计入比分，在结算时统一兑换。

## 入侵特效（每次夜袭都有）
- 入侵前 5 秒：警告横幅 + 警报声 + 屏幕边缘红光脉冲。
- 怪物登场：顶部出现传送门光效 + 烟雾，小鬼从传送门走出来（不是凭空出现）。
- 入侵期间：天空变暗、血月变红、屏幕轻微震动（可开关，设置里加“震动开关”）。
- 小鬼被击败：爆炸粒子 + 金币飞溅 + 击杀音效。
- 入侵结束：显示“入侵已击退！”横幅 + 奖励结算弹窗。

## 终极 Boss（每 5 波出一次）
- 每第 5 波的第一批出现空洞之王。体型约 2 倍，固定 800 HP，专属紫色光环和皇冠。生命条与护盘阈值读取实际满血值。
- Boss 登场（和普通波次明显不同）：大地震动 + 怒吼音效 + 全屏红闪 + 顶部出现 Boss 血条（显示剩余血量），横幅写“BOSS 来袭！”而不是普通警告。
- Boss 被击败：大爆炸粒子 + 金色金币雨 + 200 金币 + 随机 1 个道具（锤子/洗牌/彩虹棋子三选一）。
- Boss 到终点扣店主 5 HP。Boss 击杀奖励为 200 金币和随机道具，Blitz 改为 2,000 分和随机道具。
- 普通波次 vs Boss 效果对照：
  - 警告：普通 = 警告条 + 警报声；Boss = 全屏红闪 + 怒吼 + Boss 血条
  - 登场：普通 = 传送门 + 烟雾；Boss = 大地震动 + 紫色传送门 + 光环
  - 击杀：普通 = 爆炸粒子 + 金币飞溅；Boss = 大爆炸 + 金色金币雨 + 道具掉落
  - 奖励：普通 = 50 + 10/只；Boss = 200 + 随机道具

## 实现规则
- `td.js` 定义波次和敌人数值。`game.js` 驱动炮塔、入侵、粒子和音效；没有单独的旧版战斗入口。
- 存档向后兼容：raidWave 计数保留；新增 boss 计数（第几次夜袭）和震动开关，旧存档默认补上。
- 无尽、关卡和 Blitz 共用这套波次。关卡的固定波数和各模式时间见 STEP12。
- 语言：所有新文案默认英文，沿用现有的 game-copy.js 语言系统，中/EN 切换同样适用。
- 不要动 vendor/、.kiro/、README、ASSETS-CREDITS.md。
- 验证：通过 `node --check` 后实测完整波次、Boss 击杀与随机道具、怪物漏过后扣血、屏幕震动开关，以及 320px 和 375px 下预警和 Boss 横幅不遮挡 HUD（见 STEP11）。

## English implementation prompt
Use the Step 12 tower-defense rules for all raids. Keep the 5-second warning, portal and smoke, blood moon, shake setting, kill effects, and payout. Every fifth wave starts with an 800-HP boss with a distinct entrance and health bar. Enemies damage the shopkeeper on arrival; towers attack automatically. Keep warning and boss notices below their HUD readings at narrow and wide widths.
