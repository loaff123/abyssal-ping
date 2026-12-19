# ABYSSAL PING

**English** · [简体中文](README.zh-CN.md)

**[Play in your browser](https://roguevariable.itch.io/abyssal-ping)** · [Build and play on Windows](#build-and-play-on-windows)

A sonar pulse lights up the reef. It also tells the creatures in the dark where to find you. Coast past them in silence, lure them into a thermal vent, or hook a mine with your harpoon and sling it into their path.

Explore five depths, each with a fixed map and a distinct ecosystem. Choose from ten upgrades and face the Crowned Leviathan in a three-phase battle. This deep-sea action game uses TypeScript, HTML5 Canvas and Web Audio. You can switch between English and Simplified Chinese during play.

![ABYSSAL PING](docs/screenshots/01-title.png)

| Twilight reef · Sonar contours | Thermal rift · Decoy ambush | Abyssal throne · Crowned Leviathan |
| :---: | :---: | :---: |
| ![A sonar sweep reveals the reef](docs/screenshots/02-sonar-contours.png) | ![Ambush at a thermal vent](docs/screenshots/04-thermal-rift.png) | ![Crowned Leviathan](docs/screenshots/06-crowned-leviathan.png) |

## Build and play on Windows

**Build the game once before running the launcher.** The repository ships the source. The launcher serves the files in `dist/`, which the build creates. Open PowerShell in the project directory with Node.js and pnpm installed. The tested versions are Node.js 22.19.0 and pnpm 12.10.1.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
.\play.bat
```

On later visits, double-click **`play.bat`** and leave its window open. If the browser stays closed, open the address printed in the launcher. It normally uses `http://127.0.0.1:4177/` and switches ports if necessary. Close the launcher or press **Ctrl+C** to stop the server.

- **Audio** starts with your first click or keypress. Use desktop Chrome with a mouse and keyboard. Headphones help you locate echoes amid the four layers of adaptive music and 53 sound effects.
- **Offline play** requires Node.js, `play.bat`, `scripts/serve.mjs` and the built `dist/` folder. Use the launcher so the browser can load the game's modules over HTTP.
- **Records** and settings stay in the current browser profile and depend on the port. Changing browsers, profiles or ports gives you a separate save. Closing the tab ends your current dive.

## Your first dive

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

## Modes and records

- **Direct dives** let you start at any depth and continue downward. Depths two through five come with one to four upgrades. Direct dives count toward individual depth records. Only a full campaign from the beginning updates campaign records.
- **Endless mode** challenges you to clear each wave of enemies and gives you an upgrade between waves. When fewer than three upgrades remain, repairs, protection or speed boosts fill the spare slots. Losing pressure sends you back to wave one. Your highest score and furthest wave remain on record.
- **Grades** combine time (30 points), hull integrity (25), tactics (20) and relic recovery (25). In a standalone dive to depth five, the core is the recovery objective. S starts at 90, A at 75 and B at 55. Lower scores earn C. Best grade, highest score and fastest time are tracked separately.
- **Tactics** include slinging targets, breaking crab armor, luring enemies into vents, causing electrical shorts, tearing off resonant segments, interrupting a charge with Over-Ping and hitting the boss with mines. Each maneuver refreshes a 4.5-second combo window. A single impact counts once, even if it causes multiple effects. Ordinary hits and creatures wandering into vents on their own earn no tactics points.
- **Tactics points** equal the higher of your longest combo × 5 and total maneuvers × 4, capped at 20. A four-hit combo or five separate maneuvers earns full points. Both counters carry across depths. A retry rolls back only the failed attempt's tactics.

## Development and checks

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
