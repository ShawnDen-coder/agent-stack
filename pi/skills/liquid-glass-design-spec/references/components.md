# 可复用组件规范（Components）

> 所有尺寸、色值、圆角与动效均引用 [tokens.json](tokens.json) 与 [tokens.md](tokens.md)；玻璃渲染细节遵循 [liquid-glass.md](liquid-glass.md)。

---

## 1. 浮窗玻璃按钮体系

| 组件                                                  | 高度与圆角                                                                                       | 文字样式                                                                  | 玻璃染色（Rest / Hover / Press / Disabled）      | 附加视觉                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| **Primary Glass Button**（主操作）                    | `size.control.lg` (`44pt`)，圆角 `radius.lg` (`14pt`)；紧凑态 `36pt / 10pt`                      | `font.cta` (`14pt semibold`)，`darkInk.onPrimaryGlassButton` (`#0F0F0F`)  | `.clear` + 白染 `0.92 / 0.98 / 0.80 / 0.38`      | 底部白色柔光投影 `white 0.14`（hover `0.24`），`radius 16, y 4`；`motion.hover / press` |
| **Secondary Glass Button**（次操作）                  | `size.control.lg` (`44pt`)，圆角 `radius.lg` (`14pt`)；紧凑态 `36pt / 10pt`                      | `font.body` (`13pt medium`)，`white 0.88`（hover `1.0`，disabled `0.40`） | `.clear` + 白染 `0.06 / 0.12 / 0.18 / 0.03`      | 与 Primary 并排时必须包入 `GlassEffectContainer(spacing: 10)`                           |
| **Circular Glass Icon Button**（关闭/图标）           | `size.control.sm` (`28×28pt`)，`Circle()`                                                        | SF Symbol `10.5pt semibold`，`white 0.86`                                 | `.clear` + 白染 `0.06 / 0.12 / 0.18`             | `motion.iconHover / iconPress`（`1.04 / 0.96`）                                         |
| **Native Settings Glass Button**（设置侧栏卡 / 退出） | 侧栏授权卡自适应两行，退出按钮 `size.control.md` (`36pt`)；圆角严格同心 `radius.3xl - 10 = 14pt` | 系统 `.primary` 或危险红墨水                                              | macOS 26+ `.regular.tint(...).interactive(true)` | 随系统浅/深色自动切换，不写死暗色                                                       |

---

## 2. 状态与版本胶囊（Status & Version Pill）

用于浮窗顶栏右侧（与圆形关闭按钮同组 `GlassEffectContainer(spacing: 10)`）：

- **容器**：高 `size.control.sm` (`28pt`)，圆角 `radius.sm` (`10pt`)，水平内边距 `space.2_5` (`10pt`)，底色 `darkSurface.statusPill`（`rgba(0,0,0,0.24)`）。
- **构成**：`HStack(spacing: 6)` = `6×6` 语义发光圆点（`shadow radius 3, opacity 0.65`）+ `font.caption`（`11pt medium .monospacedDigit()`, `lineLimit(1)`）。
- **语义点色**：
  - 试用倒计时：`accent.amber`
  - 永久已激活：`accent.emerald`
  - 版本号（如 `v1.0.0` 或 `0.9.9 → v1.0.0`）：`accent.blue`
  - 免费模式 / 结束态：`white 0.45`

---

## 3. 液态玻璃语义微徽章（Luminous Glass Micro-Badge）

典型应用：多 Agent 用量总览首卡右上角「首要 / Primary」标签。

- **几何**：`Capsule()`，高 `size.control.xs` (`20pt`)，水平内边距 `space.2` (`8pt`)。
- **文字**：`font.micro`（`10pt semibold`），`white 0.96`。
- **材质**：`.glassEffect(.clear.tint(accent.emeraldGlassTint), in: Capsule())`；降低透明度或关闭玻璃时回退实心 `#29B86B`。
- **交互让位**：所在卡片被悬停并显示拖拽提示时，微徽章以 `0.14s easeOut` 淡出并缩至 `0.86`，绝不与提示文字重叠。

---

## 4. 单层暗色内嵌卡与发丝线（Inset Card + Hairline Divider）

暗色微极光浮窗内一切信息区（权益清单、授权详情、邀请码卡、公告分组）的统一承托容器：

- **外容器**：圆角 `radius.lg` (`14pt`)，底色 `darkSurface.insetCard`（`rgba(0,0,0,0.22)`，降透明 `0.40`），外轮廓 `0.5pt darkBorder.cardSubtle`（高对比度 `darkBorder.highContrastStroke`）。
- **内部分隔**：统一使用 **`HairlineDivider`**（`0.5pt` 高，`darkBorder.hairlineDivider`，左右各内缩 `10pt`），禁止使用系统粗灰色 `Divider()`。
- **溢出保护**：内容可能超长时外层包 `ViewThatFits(in: .vertical)`，正常高度直接展开，仅溢出时切换内部滚动画布并叠加顶部 `8pt` / 底部 `14pt` 渐隐遮罩（`.mask`）。
- **可折叠分组变体（公告卡）**：
  - 头行高约 `44pt`（`horizontal 16 / vertical 12`），左置 `22×22` 柔和配色圆章（`accent @ 0.16` 底 + `10.5pt` 图标），右置 `chevron.down` 随展开状态旋转 180°（`motion.disclosure`）。
  - 条目采用「`5×5` 语义圆点 + **标题**（`font.body semibold`）与**正文**（`font.bodySm`）分行排版」，条目间距 `space.3` (`12pt`)。

---

## 5. 卡片底部三栏下划线页脚（Underlined Footer Strip）

用于在不增加按钮视觉噪音的前提下承载次级辅助入口（如付费墙权益卡底部的邀请栏）：

- **位置**：嵌入 `Inset Card` 最底部，上方由 `HairlineDivider` 分隔，内边距 `horizontal 16 / vertical 10`。
- **三栏布局**：
  - **左栏**：操作 A（纯文字 + `.underline()`，`font.caption` `11.5pt medium`，`white 0.86`，`fixedSize(horizontal: true)`）。
  - **中栏**：动态状态摘要（如成功统计，`font.caption` `11pt medium`，`accent.emerald`，`lineLimit(1)` + `minimumScaleFactor(0.78)` 居中弹性占满）。
  - **右栏**：操作 B（纯文字 + `.underline()`，样式同左栏）。
- **规范要求**：次级页脚入口**禁止**做成胶囊或实心按钮，避免与底部主 CTA 争夺视觉重心。

---

## 6. 等宽码输入框（Code Input Field）

用于授权码（`QV-XXXX-XXXX-XXXX-XXXX`）与邀请码输入：

- **尺寸与形状**：高 `size.control.lg` (`44pt`)，圆角 `radius.md` (`12pt`)，水平内边距 `14pt`。
- **视觉**：底色 `darkSurface.inputField`（`rgba(0,0,0,0.36)`），`14–15pt medium monospaced`，`white 0.96`。
- **聚焦态**：`1pt darkBorder.focusRing`（`white 0.38`）描边。
- **反馈行**：紧贴输入框下方 `space.2` (`8pt`)，按语义着色（成功 `accent.emerald` / 待核验 `accent.amber` / 错误 `accent.coral`）。

---

## 7. 缩略态三联可视化选择器（Visual Choice Tiles）

用于「外观（浅色/深色/自动）」与「灵动岛形态（刘海/药丸/自动）」设置：

- **单砖结构**：三列均分宽度；缩略图高 `52pt`，内图圆角 `radius.xs` (`7–8pt`) + `3pt` padding + 选中外框 `1.5pt` `.primary.opacity(0.72)`（外框圆角严格同心 `radius.sm` = `10pt`）；下方 `11pt` 标题。
- **自动选项构图**：左半状态 A + 右半状态 B 以 50/50 遮罩拼合，中缝 `0.5pt` 细线分割。
- **形态缩略图规则**：**统一绘制收起态（缩略态）剪影**而非展开态，直观对比「紧贴顶边的内凹刘海」与「顶边下方悬浮的圆角药丸」。

---

## 8. 统一暗色微极光浮窗壳体（Floating Aurora Shell）

所有暗色营销、授权、邀请、公告与引导桌面卡片的唯一底座：

1. **无标题栏透明浮窗**：圆角 `radius.2xl` (`22pt`)，`isOpaque = false`，支持背景任意区域拖拽，绑定 `⌘W` 与 `Esc`。
2. **四层背板**（均 `allowsHitTesting(false)`）：
   - `NSVisualEffectView(.hudWindow, .behindWindow, .active)`
   - `darkSurface.scrimTop → scrimBottom` 暗色渐变
   - `WelcomeAuroraMetalView` 暗色微极光（按状态切换 `auroraPresets.*`）
   - 顶部居中径向光晕（`radialOpacity: 0.15`, `radius: 10→300`）
3. **顶部受光外框**：`0.75pt` `darkBorder.windowTopLitGradient` 描边。
4. **统一顶栏**：左置 `20×20` 图标 + `BrandFigtree 14pt` 品牌名；右置 `Status/Version Pill` + `Circular Glass Icon Button (xmark)`。
