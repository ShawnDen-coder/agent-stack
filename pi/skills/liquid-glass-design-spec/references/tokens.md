# Design Tokens（唯一数值真源）

> 本文档与 [tokens.json](tokens.json) 一一对应。所有组件与界面文档只引用此处的 Token 名称，不再重复写裸数字。

---

## 1. 语义色板（Color Tokens）

### 1.1 语义强调色（暗色表面 Luminous Pastels）

在暗色极光或黑色液态玻璃背景上，禁止直接使用高饱和刺眼纯色，统一采用以下 7 个高明度柔和语义色：

| Token                     | Hex / RGB                                        | 适用语义                                     |
| ------------------------- | ------------------------------------------------ | -------------------------------------------- |
| `accent.blue`             | `#5C94FA` / `(0.36, 0.58, 0.98)`                 | 主品牌光晕、默认激活态、版本状态点、公告分区 |
| `accent.emerald`          | `#4CDB90` / `(0.30, 0.86, 0.56)`                 | 成功、永久激活、邀请奖励、权益对勾、改进分区 |
| `accent.emeraldGlassTint` | `rgba(46, 219, 122, 0.40)`（实心回退 `#29B86B`） | 原生液态玻璃绿色徽章（「首要 / Primary」）   |
| `accent.amber`            | `#FABE52` / `(0.98, 0.75, 0.32)`                 | 试用倒计时、更新到期警告、待核验、亮点分区   |
| `accent.violet`           | `#AD8FFF` / `(0.68, 0.56, 1.00)`                 | 新功能分区、二级舞台极光                     |
| `accent.cyan`             | `#52D1EB` / `(0.32, 0.82, 0.92)`                 | 提醒分区、冰青色极光核心                     |
| `accent.coral`            | `#FF7A75` / `(1.00, 0.48, 0.46)`                 | 错误反馈、危险操作（停用/解绑）              |

### 1.2 暗色表面层级（Dark Surface Hierarchy）

| Token                                | 常规值                                      | 降低透明度回退值      | 角色                             |
| ------------------------------------ | ------------------------------------------- | --------------------- | -------------------------------- |
| `darkSurface.scrimTop → scrimBottom` | `white 0.062 @ 0.84` → `white 0.080 @ 0.90` | `0.98 → 0.98`         | 暗色微极光浮窗底幕               |
| `darkSurface.insetCard`              | `rgba(0, 0, 0, 0.22)`                       | `rgba(0, 0, 0, 0.40)` | 单层暗色内嵌内容卡               |
| `darkSurface.statusPill`             | `rgba(0, 0, 0, 0.24)`                       | `rgba(0, 0, 0, 0.40)` | 顶栏状态/版本胶囊                |
| `darkSurface.segmentTrack`           | `rgba(0, 0, 0, 0.28)`                       | `rgba(0, 0, 0, 0.44)` | 分段档位切换轨道                 |
| `darkSurface.inputField`             | `rgba(0, 0, 0, 0.36)`                       | `rgba(0, 0, 0, 0.50)` | 授权码/邀请码输入框              |
| `darkSurface.islandSolidShell`       | `#000000`                                   | `#000000`             | 灵动岛 Classic 实心壳 / 刘海耳廓 |

### 1.3 暗色文字与描边（Ink & Borders）

| Token                             | 值                                          | 说明                                                 |
| --------------------------------- | ------------------------------------------- | ---------------------------------------------------- |
| `darkInk.primary`                 | `rgba(255, 255, 255, 0.96)`                 | 标题、正文主信息、胶囊文字                           |
| `darkInk.secondary`               | `rgba(255, 255, 255, 0.62)`                 | 副标题、说明文字、公告正文                           |
| `darkInk.tertiary`                | `rgba(255, 255, 255, 0.46)`                 | 弱化元数据、次级图标、版权行                         |
| `darkInk.onPrimaryGlassButton`    | `#0F0F0F`（禁用 `#424242`）                 | 白色液态玻璃主按钮文字                               |
| `darkBorder.windowTopLitGradient` | 纵向 `white 0.24 → 0.08 → 0.04`（`0.75pt`） | 浮窗外框顶部受光边（高对比度：`0.44 → 0.20 → 0.04`） |
| `darkBorder.cardSubtle`           | `rgba(255, 255, 255, 0.07)`（`0.5pt`）      | 暗色内嵌卡极细轮廓                                   |
| `darkBorder.hairlineDivider`      | `rgba(255, 255, 255, 0.07)`（`0.5pt`）      | 单层卡片内部分隔线（左右各内缩 `10pt`）              |
| `darkBorder.focusRing`            | `rgba(255, 255, 255, 0.38)`（`1pt`）        | 输入框聚焦描边                                       |
| `darkBorder.highContrastStroke`   | `rgba(255, 255, 255, 0.30)`（`0.5–1pt`）    | 系统开启「增加对比度」时的通用描边                   |

### 1.4 暗色微极光 Metal 预设（`auroraPresets.*`）

| 预设             | `stop0`（主光）      | `stop1`（高光）      | `stop2`（副光）      | 顶部径向光晕            |
| ---------------- | -------------------- | -------------------- | -------------------- | ----------------------- |
| `brandBlue`      | `(0.15, 0.39, 0.92)` | `(0.22, 0.74, 0.97)` | `(0.31, 0.27, 0.90)` | `accent.blue @ 0.15`    |
| `substageIndigo` | `(0.26, 0.22, 0.79)` | `(0.51, 0.55, 0.97)` | `(0.43, 0.16, 0.85)` | `accent.blue @ 0.15`    |
| `activeEmerald`  | `(0.02, 0.59, 0.41)` | `(0.20, 0.83, 0.60)` | `(0.01, 0.52, 0.78)` | `accent.emerald @ 0.15` |
| `warningAmber`   | `(0.76, 0.25, 0.05)` | `(0.98, 0.57, 0.24)` | `(0.75, 0.09, 0.36)` | `accent.amber @ 0.15`   |

---

## 2. 字体体系（Typography Tokens）

| 角色        | 字体族                                   | 核心规则                                                                            |
| ----------- | ---------------------------------------- | ----------------------------------------------------------------------------------- |
| **Brand**   | `Figtree Variable`（`wght 500/600/700`） | 仅用于品牌字标、浮窗顶栏 Logo 文字、DMG 标题与官网 Hero                             |
| **Numeric** | `AstaSans`（`Regular/Medium/SemiBold`）  | 仅用于价格大数字、用量核心数值与小组件读数；CJK 自动级联系统字体                    |
| **UI**      | SF Pro + 系统 CJK 级联                   | 全应用正文、控件、设置与公告；一切数字/时间/百分比**必须**附加 `.monospacedDigit()` |
| **Mono**    | `SF Mono` / `ui-monospace`               | 授权码、邀请码、路径与脱敏凭证                                                      |

### 收敛后的 8 档字阶

| Token            | 字号 / 字重                    | 字距 / 行距            | 典型用途                                             |
| ---------------- | ------------------------------ | ---------------------- | ---------------------------------------------------- |
| `font.micro`     | `10pt` `.semibold`             | —                      | 液态玻璃微胶囊（「首要」）、热力图月份刻度           |
| `font.caption`   | `11pt` `.medium` / `.regular`  | `.monospacedDigit()`   | 状态胶囊、脚注、侧栏副标题、关于页合并元数据         |
| `font.bodySm`    | `12pt` `.regular`              | `lineSpacing 2.5`      | 副标题说明、公告正文、设置行副标题                   |
| `font.body`      | `13pt` `.medium` / `.semibold` | —                      | 设置行标题、卡片标题、公告条目标题、次按钮文字       |
| `font.cta`       | `14pt` `.semibold`             | 品牌栏 `tracking -0.2` | 主玻璃 CTA 按钮、浮窗顶栏品牌字标                    |
| `font.titleSm`   | `20pt` `.semibold`             | —                      | 关于页应用名、紧凑二级标题                           |
| `font.titleHero` | `24pt` `.semibold`             | `tracking -0.35`       | 浮窗主标题、等宽大号邀请码（`tracking 2.0`）         |
| `font.priceHero` | `52pt` `AstaSans.semiBold`     | `tracking -1.2`        | 付费墙主价格（货币符号 `26pt medium`，上移 `-14pt`） |

---

## 3. 圆角与同心圆标尺（Radius & Concentricity）

> **强制规则**：所有圆角矩形必须使用 `style: .continuous`；嵌套容器必须满足 **$R_{\text{inner}} = \max(0,\ R_{\text{outer}} - \text{inset})$**。

| Token         | 数值     | 适用元素                                   | 同心圆示例                               |
| ------------- | -------- | ------------------------------------------ | ---------------------------------------- |
| `radius.xs`   | `8pt`    | 侧栏选中行、缩略图内层（`7–8pt`）          | `radius.sm (10) - inset (2–3)`           |
| `radius.sm`   | `10pt`   | 状态胶囊、紧凑按钮、缩略图选中框、分段滑块 | `radius.md (12) - padding (2–4)`         |
| `radius.md`   | `12pt`   | 原生设置分组卡、输入框、分段轨道           | —                                        |
| `radius.lg`   | `14pt`   | 暗色内嵌卡、标准浮窗主/次按钮、侧栏授权卡  | `radius.3xl (24) - inset (10) = 14pt`    |
| `radius.xl`   | `16pt`   | 灵动岛任务卡、Web 门户单层卡片             | —                                        |
| `radius.2xl`  | `22pt`   | 暗色微极光浮窗外框、设置预览容器           | —                                        |
| `radius.3xl`  | `24pt`   | 原生 macOS 设置主窗口外框                  | —                                        |
| `radius.4xl`  | `26pt`   | 灵动岛展开态外轮廓                         | —                                        |
| `radius.full` | `9999pt` | 药丸态灵动岛、微徽章、圆形图标按钮         | `18pt` AI 球内缩 `(bandHeight - 18) / 2` |

---

## 4. 控件高度与间距标尺（Sizing & Spacing）

- **控件高度（严格收敛为 4 档）**：
  - `size.control.xs` = **`20pt`**（微胶囊徽章）
  - `size.control.sm` = **`28pt`**（顶栏状态胶囊、圆形玻璃图标按钮）
  - `size.control.md` = **`36pt`**（紧凑次操作按钮、侧栏退出按钮、灵动岛顶底栏）
  - `size.control.lg` = **`44pt`**（浮窗主/次 CTA 按钮、标准文本输入框）
- **间距阶梯（`space.*`）**：`4 / 8 / 10 / 12 / 16 / 20 / 24 / 32 pt`。

---

## 5. 动效曲线（Motion Tokens）

| Token                          | 参数                                              | 适用场景                   |
| ------------------------------ | ------------------------------------------------- | -------------------------- |
| `motion.hover`                 | `easeOut(0.14s)`，`scale 1.01`                    | 标准按钮悬停               |
| `motion.press`                 | `easeOut(0.09s)`，`scale 0.985`                   | 标准按钮按压               |
| `motion.iconHover / iconPress` | `easeOut(0.12s)` `1.04` / `easeOut(0.08s)` `0.96` | 圆形图标按钮               |
| `motion.disclosure`            | `cubic-bezier(0.22, 1, 0.36, 1)`，`0.24s`         | 手风琴折叠与箭头 180° 旋转 |
| `motion.stageTransition`       | `cubic-bezier(0.22, 1, 0.36, 1)`，`0.38s`         | 浮窗主/二级页面切换        |
| `motion.numericSpring`         | `spring(response: 0.28, dampingFraction: 0.84)`   | 价格/数字滚字过渡          |
| `motion.liquidAdhesion`        | `spring(response: 0.54, dampingFraction: 0.80)`   | 刘海 ↔ 药丸液态粘连变形    |

---

## 6. 多语言布局约束（6 Languages）

支持语种：`zh-Hans`、`zh-Hant`、`en`、`ja`、`ko`、`es`。

- 主/次按钮：允许 `lineLimit(2)` + `multilineTextAlignment(.center)` + `minimumScaleFactor(0.9)`，兼容西语/日语较长动词。
- 窄侧栏与单行页脚：固定 `lineLimit(1)` + `minimumScaleFactor(0.80–0.85)` + `allowsTightening(true)`。
- 动态语言窗口：所有独立浮窗须观察应用偏好对象并注入 `.environment(\.locale, locale)`，切换语言立即生效无需重开窗口。
