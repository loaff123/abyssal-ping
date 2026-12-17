# 深渊回声 · M1 开发交接

从工程根目录在 PowerShell 执行 `pnpm.cmd preview`，打开终端打印的本机网址。现有生产包位于 `dist/`，运行时无需联网。若要开发热更新，执行 `pnpm.cmd dev`。首次点击或按键后音频解锁。

## 暮光礁棚试潜

1. 按 WASD 或方向键移动，松键滑行。向金色遗物瞄准，看到锁定框后点右键或 E 拉回。小海图以金色菱形标出其余遗物。
2. 左键轻点扫 70° 扇面。长按至少 0.45 秒再松开，查看 360° 波前、镖鱼眩晕、弱点和岩壁余晖。Q 投出诱饵。Space 或 Shift 朝推进方向冲刺，静止时朝准星冲刺。
3. 重新潜入，在出生点按住右键抓住右上方的粉红镖鱼，甩向右侧红色水雷，松键看重击。钩住青绿色锚点可摆荡，松开或按空格弹射。
4. 收齐三枚遗物后，跟随青色指针进入右下方的减压闸。点卡片或按 1、2、3 安装改装，选择携带改装重玩。M1 每趟重玩携带最近选中的一项。标题的新潜航会恢复基础配置。
5. Esc 或 P 暂停。暂停和失焦会清除按住中的蓄力及牵引，防止切回时误发射。语言和音量储存在当前浏览器的本地站点数据中。

## 复测

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
pnpm.cmd test:audio
pnpm.cmd test:browser
```

- `test:audio` 在本机 Chrome 里检查首次交互，随后通过 OfflineAudioContext 渲染与游戏共用的声学图，量测回波时延、声像、混音峰值、静音恢复和警戒声部。测量不包含实体声卡和耳机。
- `test:browser` 在本机启动生产包预览和独立的无头 Chrome，完成后都关闭。实际键鼠通关阶段读取快照规划路线，世界中的敌人、水雷和碰撞正常开启。另行通过调试入口抽查失败结算及六种改装。截图保存在 `qa/m1/screens/`。脚本使用已安装的 Chrome，如路径不同可设置 `CHROME_PATH`。
- 游戏逻辑位于 `src/game/`，固定步进、输入、插值、镜头和特效管理位于 `src/engine/`。绘制、声学与界面分别在 `src/render/`、`src/audio/`、`src/ui/`。`src/main.ts` 负责场景和事件连接。
- `tests/kinetics.test.ts`、`tests/shelf.test.ts`、`tests/engine.test.ts`、`tests/audio.test.ts` 覆盖机制、几何及通关、时钟与界面、声学。

## 调试入口

在浏览器控制台调用 `window.__ABYSSAL_DEBUG__`，界面上没有调试按钮。

| 方法 | 用途 |
| --- | --- |
| `getState()` | 读取独立快照，含场景、玩家、地形、目标、声波、牵引、减压闸、升级、事件计数、镜头与导航点。世界坐标减去对应的 `camera.x` 或 `camera.y`，再乘 `camera.scale` 即浏览器 CSS 像素坐标。 |
| `getAudioStatus()` | 检查解锁、混音器、声部、回波、音效计数、压缩增益、峰值和 RMS。 |
| `loadDepth(1)` | 重置暮光礁棚。传入其他深域返回 false，保留当前场景。 |
| `openUpgradeBay()` | 直接预览升级舱，不补发遗物和分数。验证实际通关请正常进入减压闸。 |
| `triggerGameOver()` | 检查船体失压、重试及返回标题。 |
| `setLanguage('zh')`、`setLanguage('en')` | 立即切换语言，保留当前游戏状态。 |

本轮仅包含 Depth 1 与六种改装。正式 Director QA Gate 1 留给制作人。
