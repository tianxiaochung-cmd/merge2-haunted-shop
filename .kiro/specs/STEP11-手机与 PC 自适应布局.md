# STEP11-手机与 PC 自适应布局
> **冻结版说明（2026-12-04）：** 本文是当时的需求记录。冻结版战场是按地图设计的 3D 战场（STEP13 重做），关卡共 20 关、其中 7 关限时，现行数值以 STEP14 §2.3.0 为准。

## 背景
当前游戏在 PC 上显示太小：宽屏上游戏挤在中间一条窄栏里，棋盘和按钮都小，浪费了大量屏幕空间；手机上是一屏竖向布局，基本能用。本步做真正的响应式：手机和 PC 用不同的布局，PC 上把游戏放大铺满，手机保持一屏紧凑。

## 断点
- 手机：< 768px，竖向堆叠（现有布局）
- 平板：768px 起、1024px 以下，过渡布局
- PC：≥ 1024px，横向布局

## PC 布局（≥ 1024px，重点）
- 棋盘放大：棋盘尺寸随视口缩放（CSS 变量 --board-size，用 clamp/vw/vh 控制），目标在 1080p 屏上棋盘约 640–720px；棋子、字体、按钮按比例放大。
- 横向排布：棋盘居中偏左，右侧边栏放幽灵客人 + 商店 + 道具栏；顶部状态栏（金币/关卡/语言切换/静音）通栏显示。
- 整体最大宽度约 1400px，左右留白合理；不要出现横向滚动条，正常笔记本屏（1366×768）也要一屏放下，不靠页面滚动。
- 模式选择、关卡选择、商店、胜利/失败弹窗在 PC 上同样放大居中，不要缩在小框里。

## 手机布局（< 768px）
- 保持现有竖向一屏：幽灵栏在上、棋盘居中、商店在下；棋盘随屏宽缩放，触摸目标不小于 44px。
- 320px 和 375px 窄屏仍要一屏显示整张棋盘，不出现横向滚动。

## 夜袭 HUD
- 波次和剩余信息在第一行，地图名、Boss 血条、预警或 Boss 横幅依次占各自的行。Boss 血条只在有 Boss 时显示，重置视角按钮预留侧边空间。
- 中英文文案换行时，提示随 HUD 行高自然下移，不用固定像素偏移覆盖波次、倒计时或血条。

## 实现规则
- 只改 style.css / index.html / game.js（布局相关部分）；用 CSS 媒体查询 + 视口单位（clamp/vw/vh）实现，棋盘用 --board-size 变量控制。
- Three.js 画布尺寸跟随容器（resize 监听 / ResizeObserver），相机 FOV/距离按宽高比自适应；棋盘放大后不要拉伸变形。
- 不要动玩法数值、存档、语言系统、游戏逻辑；不要动 vendor/、.kiro/、README、ASSETS-CREDITS.md。
- 做完先 node --check，再浏览器实测：PC 1920×1080、1440×900、1366×768（棋盘够大、横向布局、一屏放下、无横向滚动、无溢出）；手机 390×844、375×667、320×568（一屏、无横向滚动）；控制台 0 报错；然后 git add/commit/push，汇报。

## English implementation prompt
Implement Step 11 per STEP11-手机与 PC 自适应布局.md: make the layout truly responsive — PC (>=1024px) gets a horizontal layout with a much larger board (~640-720px on 1080p), ghosts + shop + items in a right sidebar, full-width top status bar, max-width ~1400px, no horizontal scroll, fits one screen on 1366x768; mobile (<768px) keeps the current vertical one-screen stacked layout with >=44px touch targets; 320/375px screens still fit the whole board in one screen. Use CSS media queries + clamp/vw/vh with a --board-size variable; make the Three.js canvas follow its container with resize handling and aspect-adaptive camera. Do not change gameplay numbers, saves, i18n or game logic. Verify node --check + browser playtest (PC 1920x1080 / 1440x900 / 1366x768 and mobile 390x844 / 375x667 / 320x568, console 0 errors), then commit + push and report.
