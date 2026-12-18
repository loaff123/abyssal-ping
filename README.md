# ABYSSAL PING · 深渊回声

**[Play in your browser · 在线游玩](https://roguevariable.itch.io/abyssal-ping)**

[English](#english) · [简体中文](#简体中文)　|　[Build and play](#build-and-play-on-windows) · [构建与启动](#windows-开玩)

## English

A sonar pulse lights up the reef. It also tells the creatures in the dark where to find you. Coast past them in silence, lure them into a thermal vent, or hook a mine with your harpoon and sling it into their path.

Explore five handcrafted depths with distinct ecosystems, choose from ten upgrades and face the Crowned Leviathan in a three-phase battle. This deep-sea action game uses TypeScript, HTML5 Canvas and Web Audio. You can switch between English and Simplified Chinese during play.

![ABYSSAL PING · 深渊回声](docs/screenshots/01-title.png)

| Sonar contours · 暮光礁棚 | Decoy ambush · 热泉裂谷 | Crowned Leviathan · 海渊王座 |
| :---: | :---: | :---: |
| ![A sonar sweep reveals the reef · 声呐等高线](docs/screenshots/02-sonar-contours.png) | ![Ambush at a thermal vent · 热泉裂谷](docs/screenshots/04-thermal-rift.png) | ![Crowned Leviathan · 渊冕巨兽](docs/screenshots/06-crowned-leviathan.png) |

### Build and play on Windows

**Build the game once before running the launcher.** The repository ships the source. The launcher serves the files in `dist/`, which the build creates. Open PowerShell in the project directory with Node.js and pnpm installed. The tested versions are Node.js 22.19.0 and pnpm 12.10.1.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
.\play.bat
```

On later visits, double-click **`play.bat`** and leave its window open. If the browser stays closed, open the address printed in the launcher. It normally uses `http://127.0.0.1:4177/` and switches ports if necessary. Close the launcher or press **Ctrl+C** to stop the server.

- **Audio** starts with your first click or keypress. Use desktop Chrome with a mouse and keyboard. Headphones help you locate echoes amid the four layers of adaptive music and 53 sound effects.
- **Offline play** requires Node.js, `play.bat`, `scripts/serve.mjs` and the built `dist/` folder. Use the launcher so the browser can load the game's modules over HTTP.
- **Records** and settings stay in the current browser profile and depend on the port. Closing the tab ends your current dive.

### Your first dive

Start a campaign and follow the gold markers. Collect all the relics in each of the first four depths (3, 3, 4 and 4), then pass through the open airlock and choose an upgrade. Your upgrades carry over to the final depth. If you lose pressure, you can retry from the entrance to that depth. Time spent on failed attempts counts toward the total.

| Input | Action |
| --- | --- |
| WASD or arrow keys | Thrust. Release to coast silently. Aim the light and harpoon with the mouse. |
| Left mouse | Tap for a narrow sonar pulse. Hold for 0.45 seconds and release for an Over-Ping in all directions. |
| Right mouse or E | Retrieve a relic, latch onto an anchor and release to launch yourself, or fling an enemy or mine into a wall or another creature. |
| Space or Shift | Dash in the direction of thrust, or toward the cursor when stationary. |
| Q | Throw an acoustic decoy to draw enemies away or lure them into a vent. |
| Esc or P | Pause or resume. Check upgrades, the field guide and controls while paused. |
| 1, 2 or 3 | Choose an upgrade card. You can also click it. |

**Crowned Leviathan.** Use sonar to reveal the segments along its back. Hold the harpoon to tear them off, or hurl mines at the beast. When its crown opens to charge, time an Over-Ping so the wave hits it during the charge. Pull at the exposed core while it’s stunned. Watch for a return charge in the last phase. When the finishing prompt appears, aim at the golden core and hold the right mouse button.

### Modes and records

- **Direct dives** let you start at any depth and continue downward. Depths two through five come with one to four upgrades. Direct dives count toward individual depth records. Only a full campaign from the beginning updates campaign records.
- **Endless mode** gives you an upgrade between waves. When fewer than three upgrades remain, repairs, protection or speed boosts fill the spare slots. Losing pressure sends you back to wave one. Your highest score and furthest wave remain on record.
- **Grades** combine time (30 points), hull integrity (25), tactics (20) and relic recovery (25). In a standalone dive to depth five, the core is the recovery objective. S starts at 90, A at 75 and B at 55. Lower scores earn C. Best grade, highest score and fastest time are tracked separately.
- **Tactics** include slinging targets, breaking crab armor, luring enemies into vents, causing electrical shorts, tearing off resonant segments, interrupting a charge with Over-Ping and hitting the boss with mines. Each maneuver refreshes a 4.5-second combo window. A single impact counts once, even if it causes multiple effects. Ordinary hits and creatures wandering into vents on their own earn no tactics points.
- **Tactics points** equal the higher of your longest combo × 5 and total maneuvers × 4, capped at 20. A four-hit combo or five separate maneuvers earns full points. Both counters carry across depths. A retry rolls back only the failed attempt's tactics.

### Development and checks

Use `pnpm.cmd dev` during development. Rebuild after source changes so the launcher serves the latest version.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
.\play.bat --check
pnpm.cmd test:audio
pnpm.cmd test:browser
```

The launcher check verifies static files and shuts down automatically. Both Chrome tests use temporary profiles. Set `CHROME_PATH` if Chrome is installed elsewhere. The audio test renders offline with Web Audio. The browser test serves `dist/` and completes the campaign with keyboard and mouse input.

[Browse seven game screenshots](docs/screenshots/). Running the [browser test](qa/m2/smoke.mjs) generates a larger set in `qa/m2/screens/`. These local captures cover menus (01–09), controls (10–19), lighting and wildlife (21–24), upgrades (30), resolution, failure and endless play (34–36), the boss and core extraction (40–43), and campaign progression and records (50–56).

The console object `window.__ABYSSAL_DEBUG__` provides `getState()`, `getAudioStatus()`, `loadDepth(1..5)`, `startEndless()`, `setLanguage('zh'|'en')`, `openUpgradeBay()`, `setBossPhase(1|2|3|'finisher')`, `triggerVictory()` and `triggerGameOver()`. State snapshots are independent of the live simulation. Forcing the upgrade bay, a boss phase or a result disables record updates for that dive.

## 简体中文

[直接在 itch.io 游玩](https://roguevariable.itch.io/abyssal-ping)，无需本地构建。

独立运行的深海声呐战术动作游戏（5 大手工深域 · 5 种深海生态 · 10 项潜航器改装 · 三阶段「渊冕巨兽」Boss 战 · 原生 Web Audio 四声部动态配乐与 53 种声效 · 中/英实时切换）。建议使用桌面版 Chrome、键盘和鼠标，戴耳机更容易辨别回波方向。

### Windows 开玩

**从 GitHub 下载的源码需要先构建一次。** 安装 Node.js 和 pnpm 后，在项目根目录打开 PowerShell，依次运行下列命令生成 `dist/`。

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
```

双击项目根目录的 **`play.bat`**。保留弹出的窗口，游戏会在默认浏览器中打开。首次点击或按键后启用声音。结束时关闭启动窗口或按 `Ctrl+C`。

- 已构建的版本只需要 Node.js、`play.bat`、`scripts/serve.mjs` 和 `dist/`。无须联网，直接打开 HTML 会受浏览器模块加载限制。
- 默认地址为 `http://127.0.0.1:4177/`。浏览器没有自动打开时，访问窗口显示的地址。端口占用时会另选端口。
- 设置和最佳战绩保存在浏览器本地。切换浏览器、用户配置或端口会使用不同的存档。关闭页面会结束当前潜航。

### 第一趟潜航

选「开始潜航」。声呐能显出地形和潜伏者，也会惊动它们。沿金色指引收齐遗物，驶入开启的减压闸。前四层各有 3、3、4、4 枚遗物，每次过闸选一件改装，累计带到海渊王座。失压后可以从本层入口重试，失败耗时计入总时长。

| 输入 | 操作 |
| --- | --- |
| WASD / 方向键 | 推进，松键静默滑行。鼠标控制灯光与瞄准 |
| 左键 | 轻点发窄角声呐，按住 0.45 秒后松开释放全向 Over-Ping |
| 右键 / E | 回收遗物，抓住锚点后松开弹射。拖动敌人或水雷，甩向岩壁或同伴 |
| Space / Shift | 朝推进方向冲刺，静止时朝准星冲刺 |
| Q | 投掷声学诱饵，引开追兵或诱入热泉 |
| Esc / P | 暂停或继续。在暂停菜单查看已装改装、图鉴和操作 |
| 1 / 2 / 3 | 在升级舱选择卡片，也可用鼠标点击 |

**渊冕巨兽**　先用声呐点亮背节，按住鱼叉扯断背节或投掷渊雷。王冠张开蓄力时让 Over-Ping 波前击中巨兽，趁眩晕拉扯渊心。末段留意折返冲锋，出现终结提示时瞄准金色渊心并按住右键。

### 模式与记录

- **深域直潜**可任选起点并继续向下，第二至五层预装 1 至 4 项改装。直潜更新单层战绩，完整战役纪录只在「开始潜航」通关后更新。
- **无尽海渊**以清除每波敌人为目标。波间可改装，剩余改装不足三项时用维修、防护和加速补足选项。失压后从第一波重新开始，保留最高分及最远波次。
- **评级**由耗时 30 分、船体保持 25 分、战技表现 20 分、遗物回收 25 分组成。单独挑战第五层以渊心为回收目标。S、A、B 的分界为 90、75、55，其余为 C。最高评级、最高分和最快时间分别保存。
- **战术动作**包括动能甩击、壳蟹破甲、热泉诱杀、电弧短路、撕裂共振背节、强声呐对冲打断和渊雷命中巨兽。每次成功动作刷新 4.5 秒连击窗口。同一次撞击引发的破甲、短路或连环爆炸只计一次，普通伤害和无目标的巡游生物误入热泉不计。
- **战技分**取「最高连击 × 5」与「累计战术动作 × 4」中较高的一项，上限 20 分。连续 4 招或分散完成 5 次动作均可拿满。换层保留动作总数与最高连击，重试只撤回本层失败尝试的战技记录。

### 源码构建与验证

已验证环境为 Node.js 22.19.0、pnpm 12.10.1、Windows Chrome。仅有源码时在项目目录执行下列命令。日常开发使用 `pnpm.cmd dev`，改过源码后重新运行 `pnpm.cmd build` 才能让启动器加载新版本。

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
.\play.bat --check
pnpm.cmd test:audio
pnpm.cmd test:browser
```

`--check` 只检查启动器和静态资源，完成后自动关服。两项 Chrome 测试使用隔离的临时配置。Chrome 位于非默认位置时可预设环境变量 `CHROME_PATH`。音频测试用原生 Web Audio 离线渲染，浏览器测试从 `dist/` 启动并用键鼠走完整战役。

**截图索引**　仓库收录了 [7 张游戏截图](docs/screenshots/)。运行[浏览器测试](qa/m2/smoke.mjs)后，更多截图会保存在本地 `qa/m2/screens/`。其中 01–09 为双语菜单，10–19 为操控，21–24 为深域明暗和生态，30 为十项改装，34–36 为分辨率、失败及无尽，40–43 为巨兽和扯核，50–56 为连续战役、升级与战绩。

**QA 接口**　控制台对象 `window.__ABYSSAL_DEBUG__` 提供 `getState()`、`getAudioStatus()`、`loadDepth(1..5)`、`startEndless()`、`setLanguage('zh'|'en')`、`openUpgradeBay()`、`setBossPhase(1|2|3|'finisher')`、`triggerVictory()`、`triggerGameOver()`。状态快照与实际世界隔离。强制开舱、切换巨兽阶段或触发结算后，该趟潜航不再更新纪录。
