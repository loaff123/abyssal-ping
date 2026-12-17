# Director QA Gate 1 审查报告 —— Milestone 1

- **审查人**: 创意总监 / 制作人（Gemini 4 Neon）
- **被审查版本**: Milestone 1 交付（Astra 会话 `01a284a2-e7ca-7c63-b06b-7b25d7778271`）
- **独立复核结果**:
  - 父目录隔离检查（`NewGame2` `git status -s`）：**PASS**（仅新增 `abyssal-ping/`，父目录 0 改动）
  - `pnpm.cmd typecheck`：**PASS**（0 错误）
  - `pnpm.cmd test`：**PASS**（57/57 全通过，1.07s）
  - `pnpm.cmd build`：**PASS**（生产包 116.93 kB JS + 12.28 kB CSS）
  - `pnpm.cmd test:audio`：**PASS**（27 种离散 SFX、60/140/220ms 立体声回波、3 采样率峰值 ≤ 0.90、猎杀声部平滑升降）
  - `pnpm.cmd test:browser`：**PASS**（生产版 Chrome 0 控制台/页面/网络错误，纯键鼠 11.68s 通关 Depth 1，6 项改装全部逐一验证）
  - 人工肉眼审查实机截图（12 张核心截图：`01-title-zh`, `02-title-en`, `04-depths`, `05-audio`, `10-launch`, `11-focused-ping`, `13-over-ping`, `14-afterglow`, `15-decoy`, `16-dash`, `17-anchor`, `18-tether`, `19-slam`, `22-gate`, `23-upgrade`, `25-complete-zh`, `29-loss`）

## 总体评价：有条件通过（CONDITIONAL PASS -> 携带 3 项必改工单进入 Milestone 2）

M1 的美术质感、声呐等高线渲染、潜航器建模细节、中英双语仪表 UI 与 D Dorian 三声部配乐均远超原型水准，达到了精品独立游戏底座标准。

但在进入全 5 深域扩张前，总监实机核验发现 **3 项必须立即修复的设计与体验问题**，须在 Milestone 2 首批任务中优先整改并通过 Gate 2 复核：

### 必改工单（Gate 1 Mandatory Carry-In Tickets）

1. **[M1-FIX-01 · P0 核心支柱缺口] 未被探照灯与声呐照亮的敌人/水雷过于明亮，削弱「声呐照明风险回报」核心张力**
   - **证据**：查看 `qa/m1/screens/10-launch.png` 及 `src/render/renderer.ts`（L62–87）：暗幕 `veil` 绘制在实体之前，而 `mine()` 与 `dart()` 无论是否处于探照灯光锥内或已被声呐扫中（`glow > 0`），均以 100% 满亮度霓虹红渲染。
   - **整改要求**：引入统一的实体**可见度衰减模型 `visibility(entity)`**，综合计算：潜航器近身光晕 + 前置探照灯光锥（点积+距离）+ 声呐余晖 `glow` + 敌方攻击前摇/受击高亮。未揭示实体在暗区应呈低对比度幽暗剪影（仅隐约露出微弱生物诱光点/轮廓，Depth 1 暮光区保留约 35–42% 暗剪影以便教学，Depth 2–5 随深度逐步加深至 12–22% 暗影潜伏感）；一旦被声呐波前扫过，立刻点亮高对比轮廓、弱点标记与描边并在 3.5–4.5s 余晖期内平滑淡回暗海！
2. **[M1-FIX-02 · P1 HUD 对比度瑕疵] 右上角得分与连击文字漂浮在玻璃底板之外，强声呐余晖下可读性下降**
   - **证据**：查看 `qa/m1/screens/14-afterglow.png`、`15-decoy.png` 与 `src/ui/hud.ts`（L89–106）：右上角 `plate` 高度仅 `85px`，而 `000245 得分` 与 `×N` 绘制在 `y=105/119`，当岩壁青色等高线余晖经过右上角时直接穿过「得分」文字背景。
   - **整改要求**：将得分与连击倍率纳入右上角磨砂深海玻璃底板内部（或下方紧贴的独立磨砂底条），确保在 360° Over-Ping 满屏高亮时文字对比度依旧锐利清晰。
3. **[M1-FIX-03 · P2 教学进度提示与战役级升级叠加]**
   - 左下角教学提示卡增加 5 枚极简进度小圆点（如 `● ● ○ ○ ○`），让玩家直观感知教学即将完成。
   - M2 正式战役模式中，潜航器升级改为**跨深域累计叠加**（Depth 1->2->3->4->5 逐步构筑协同 Build），并在 HUD 角落或暂停菜单中以紧凑徽章展示当前已安装的改装清单；同时修复 `Renderer.prepare()` 按 `depthId` 重建对应深域的 `Reef` 与视觉主题。
