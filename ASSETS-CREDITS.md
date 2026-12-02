# 素材署名 / Asset Credits

运行时只读取本地文件。下表的链接仅供查证，不参与游戏加载。
`vendor/assets/` 下的素材按表中的来源和许可归属。受限素材包仅保留游戏运行或重建所需文件及许可。

| 本地目录 / 文件 | 来源及作者 | 许可证 | 游戏内用途 |
| --- | --- | --- | --- |
| `kenney-ui/` | [Kenney UI Pack](https://kenney.nl/assets/ui-pack)，Kenney Vleugels（Kenney） | CC0 1.0 | 设置复选框及 Kenney Future 标题字体；旧功能图标只保留在素材库 |
| `kenney-particles/` | [Kenney Particle Pack](https://kenney.nl/assets/particle-pack)，Kenney Vleugels；滤镜模板贡献者见包内 `LICENSE.txt` | CC0 1.0 | `spark_04.png` 合成、交单、击退和棋盘余烬；`star_04.png` 合成及贵宾服务；`flare_01.png` 夜袭警报与经典路灯的批量光晕、地面光斑 |
| `kenney-audio/rpg/` | [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio)，Kenney Vleugels；包内 `license.txt` | CC0 1.0 | `handleCoins.ogg` 金币，`metalClick.ogg` 交单，`creak2.ogg` 夜袭警报，`metalLatch.ogg` 攻击 |
| `kenney-audio/ui-sfx/` | [Kenney 音频素材目录](https://kenney.nl/assets/category:Audio)，Kenney Vleugels | CC0 1.0 | `click1.wav` 界面点击，`switch8.wav` 合成 |
| `kenney-graveyard/` | [Graveyard Kit 5.0（Kenney 发布于 OpenGameArt）](https://opengameart.org/content/graveyard-kit)，Kenney Vleugels | CC0 1.0，见包内 `License.txt` | 三种松树、雕脸南瓜、灯柱、小墓屋、骷髅、僵尸、吸血鬼与幽灵模型及原始调色图；幽灵模型用于店主和场景幽灵；运行 `node vendor/tools/build-trees.cjs` 重建本地 `trees.js` |
| `pixor/scarecrow-selout-48.png` | [Scarecrow](https://pixor.art/library/seasonal/scarecrow/)，Frakassets | CC0 1.0 | 经典与试炼共同使用的稻草人体素模型参考 |
| `tbbk/pixel-raven.png` | [Pixel Raven](https://opengameart.org/content/pixel-raven)，tbbk | CC0 1.0 | 经典模式乌鸦的六个飞行帧，经夜景改色后作为逐像素 3D 浮雕随世界方向转向；居民与敌人共用 |
| `polyhaven/black_painted_planks/` | [Black Painted Planks](https://polyhaven.com/a/black_painted_planks)，Dimitrios Savva | CC0 1.0 | 木地板：`diff`、`nor_gl`、`rough` |
| `polyhaven/broken_brick_wall/` | [Broken Brick Wall](https://polyhaven.com/a/broken_brick_wall)，Amal Kumar | CC0 1.0 | 砖墙：`diff`、`nor_gl`、`rough` |
| `polyhaven/moonlit_golf/moonlit_golf_2k.hdr` | [Moonlit Golf](https://polyhaven.com/a/moonlit_golf)，Greg Zaal | CC0 1.0 | Three.js HDR 环境光和反射 |
| `spooky-bits/Spooky-Bits-16x16/` | [Spooky Bits](https://leckie1989.itch.io/spooky-bits-free-16x16-halloween-pixel-pack)，Leckie Pixel Studio（leckie1989） | CC0 1.0，见 `LICENCE.txt` | 经典八阶 `64×64` 像素表面的原图；动作参考；`singles/1x/creatures/black_cat.png` 为两种模式的四足黑猫模型造型参考 |
| `trial-actors.js`、`classic-art.js` | 项目内制作，角色模型及浮雕原图来源见本表 | 项目 MIT，见仓库 `LICENSE` | 两种模式共用关节模型与步态；经典地图怪物、居民渲染可转向的实时模型，订单顾客仍使用预烘 `64×64` 像素帧 |
| `vendor/pixelfx/` | [pixelfx](https://github.com/patch-gg/pixelfx)，Patch、Hugo Duprez；固定上游提交 `5294518` | MIT，见 [LICENSE](vendor/pixelfx/LICENSE) 和 [NOTICE.md](vendor/pixelfx/NOTICE.md) | 经典和试炼共用 Fireball（T1）、Laser bolt（T4）、Poison cloud（T5）、Sunburst（T6）、Plasma explosion（T7）。试炼上供及交单使用 Collect burst、Coin spin。均从本地按游戏色板调色渲染 |
| `vendor/pixelfx/src/fx/nature/{tornado,_lib}.js` | [pixelfx Tornado](https://github.com/patch-gg/pixelfx/blob/5294518/src/fx/nature/tornado.js)，Patch，固定上游提交 `5294518` | MIT，见 `vendor/pixelfx/LICENSE` | 经典和试炼共用，T2 青白龙卷风、T8 暖金龙卷风。保留上游的旋转风带、卷叶和尘屑，按游戏色板调色 |
| `vendor/assets/classic-{collect-burst,plasma-explosion}.png` | 同上 pixelfx 上游提交 `5294518`，Patch、Hugo Duprez | MIT，见 `vendor/pixelfx/LICENSE` | 按经典色板导出的 12 FPS 透明图集：合成、献礼、普通击退闪光和 Boss 爆炸；从本地 PNG 播放，无新增运行时依赖 |
| `vendor/assets/attack-atlas.js` | 同上 pixelfx 源码和游戏配色 | MIT，见 `vendor/pixelfx/LICENSE` | 双击 HTML 时播放的本地内嵌图集；用 `node vendor/tools/build-attack-atlas.mjs` 从相同动画帧重建（仅生成时使用 FFmpeg） |
| `garebear/halloween-pack/` | [Halloween Asset & Audio SFX Pack (FREE)](https://garebearproductionz.itch.io/halloween-asset-audio-sfx-pack-free)，GareBearProductionz 发布，包内署名 TizWildin Entertainment | 包内 `LICENSE.txt` 的自定义许可：可商用、修改及随成品发行，不得作为独立素材包、素材库或训练数据集再分发，也不得冒称原创 | 原顾客四帧及飞怪蝙蝠两帧转成逐像素浮雕，使用统一灯光和调色；未再下载素材包 |
| `garebear/halloween-pack/audio/music/haunted_hollow_full_song.ogg` | 同一 itch.io 页面单独提供的《Haunted Hollow》完整版，TizWildin Entertainment / GareBearProductionz | 同页发布的素材使用条款；不是 CC0，不单独再分发 | 本地循环背景音乐 |
| `willosuna/LICENSE.txt` | [Pixel Halloween Pack Lite](https://willosuna.itch.io/pixel-halloween-pack-lite)，Willosuna | 包内 `LICENSE.txt` 的自定义许可：个人及商用项目免版税，可修改；不得将图像本身作为素材包、素材库或合集再分发 | 本版未引用，只保留许可记录 |
| `haunted-night.svg`、`haunted-outskirts.svg`、`haunted-fog.svg`、`shop-visuals.js` | 本项目原创 | 本项目 MIT 许可证 | 血月夜景、雾、八级 3D 模型与棋盘装饰；旧光标和皇冠 SVG 现已停用 |
| `pixel-art.js`、`game.js`、`shop-visuals.js` | 本项目原创像素画、模型渲染 | 本项目 MIT 许可证；Spooky Bits 参考素材见本表对应条目 | 地表材质、Kenney 店主四档表情、功能图标、光标、皇冠；T3 攻击复用原塔模型和四帧翅膀姿态，T7 飞行复用原骷髅头；物品、皮肤、彩虹棋和石台的透明缩略图由游戏模型生成 |
| Spooky Bits `animations/1x/creatures/bat_fly_strip4.png`、`animations/1x/ghosts/ghost_shy_float_strip4.png` | Leckie Pixel Studio（同上） | CC0 1.0 | 两组四帧的翅膀和漂浮轮廓转译为 `shop-visuals.js` 的 T3/T4 关节关键姿势；3D 网格和其余动作是本项目原创 |
| `battle-scenery.js`、`pixel-art.js` 怪物屋 | 本项目原创 3D 网格与像素材质 | 本项目 MIT 许可证 | 涵洞、墓室、庄园门房、晶石岩口、古堡符文门；复用原创石砖与碎岩贴图，新增木纹贴图 |

[CC0 1.0 全文](https://creativecommons.org/publicdomain/zero/1.0/)；
[Poly Haven 许可说明](https://polyhaven.com/license)。
现有 Three.js 引擎（运行时 r148，另有未引用的 r160 模块）由 Three.js Authors 开发，MIT，见 [许可证](vendor/THREE-LICENSE.txt)。

## 八级像素材质原图

全部原图位于 Spooky Bits 的 `singles/1x/`。经典模式将下表的图案转成 3D 表面的像素纹样，保留各级物品轮廓；48×48 缩略图全部从实际棋盘 3D 模型生成。

| 等级 | 物品 | Spooky Bits 原图与改动 |
| --- | --- | --- |
| 1 | 蜡烛 | `props/candle.png` 原图 |
| 2 | 南瓜 | `pumpkins/pumpkin_grin.png` 原图 |
| 3 | 蝙蝠糖 | `creatures/bat.png` 调色 + `candy/candy_wrap.png` |
| 4 | 幽灵饼干 | `ghosts/ghost_shy.png` 调成饼干色 |
| 5 | 女巫药水 | `props/spooky_potion.png` 原图 |
| 6 | 闹鬼灯笼 | `props/cauldron.png` + `props/candle.png`，重配幽绿火光 |
| 7 | 骷髅蛋糕 | `creatures/skull.png` + 调色的 `candy/chocolate.png` 蛋糕底 |
| 8 | 金南瓜 | `pumpkins/pumpkin_wink.png` 调成金色 |

仓库根目录运行 `node vendor/tools/build-assets.cjs`（需要 Node.js、FFmpeg 和 OpenEXR 的 `exrmaketiled`），
即可更新 `vendor/assets/webgl-data.js`。浏览器运行游戏无需生成工具。
公开发布时保留游戏实际使用的素材及署名，不要把受限原 ZIP 或未用文件作为可独立获取的素材库发布。
