# Liquid Glass（液态玻璃）视觉与工程规范

> **本篇核心目标**：讲清 macOS 26+ 原生 Liquid Glass 的光学分层、WindowServer 渲染限制、暗色微极光协同、四态降级策略与 AI 常见误区，确保生成出的玻璃界面**通透、无伪影、高可读、零性能隐患**。

---

## 1. 液态玻璃的光学分层原则

Liquid Glass 不是「给所有卡片加半透明模糊」，而是一套**前景交互折射层 + 背景承托层**的光学系统：

```text
Layer 4 · 交互玻璃控件（按钮 / 顶栏关闭键 / 微胶囊徽章）
          → 使用 .glassEffect(.clear.tint(...).interactive(true)) + GlassEffectContainer
Layer 3 · 阅读内容容器（权益列表 / 公告分组 / 邀请码卡）
          → 使用非玻璃暗色内嵌卡 darkSurface.insetCard (rgba(0,0,0,0.22)) + 0.5pt 发丝线
Layer 2 · 氛围光层（暗色微极光 Metal + 顶部径向高光）
          → 提供丰富的低频色相折射源，让上层玻璃边缘产生自然色彩折射
Layer 1 · 窗体磨砂底座（hudWindow behindWindow blur + 暗色渐变底幕）
          → 隔绝桌面杂乱像素，确保暗色文字对比度稳定
```

### 三条视觉黄金法则

1. **玻璃必须「有东西可折射」**：
   - 在纯黑或死灰底上，液态玻璃会退化成廉价灰块。浮窗下方放低饱和**暗色微极光**，设置页实时预览下方保留**未压暗的原图壁纸**（不叠黑色压暗蒙版），才能呈现真实边缘折射与高光流转。
2. **禁止玻璃叠玻璃（No Glass-on-Glass）**：
   - 玻璃容器内部的长文本区（如公告条款、权益列表、任务详情）必须使用哑光暗色内嵌卡（`darkSurface.insetCard`）或纯色层，避免双重折射造成文字发灰、重影与 GPU 过载。
3. **清透玻璃与常规玻璃分工明确**：
   - **`.clear`（清透玻璃）**：用于深色极光浮窗按钮、灵动岛外玻璃壳、绿色「首要」微胶囊——折射感强、边缘高光锐利。
   - **`.regular`（常规玻璃）**：用于原生 macOS 设置窗口控件（侧栏授权卡、前进/后退胶囊、退出按钮）——融入系统原生浅/深色桌面。

---

## 2. macOS 26 / 27 工程避坑指南（AI 必读）

### 2.1 WindowServer 解析 SDF 规则（杜绝底角亮点与毛边）

- **MUST**：传入 `.glassEffect(_, in: shape)` 的 `shape` **必须是 SwiftUI 原生解析形状**：
  - `RoundedRectangle(cornerRadius: r, style: .continuous)`
  - `Capsule(style: .continuous)`
  - `Circle()`
- **NEVER**：不要将自定义 `Path`（如带顶部内凹耳廓的复杂 `IslandNotchShape`）直接传给 `.glassEffect`。WindowServer 遇到非解析 `Shape` 会回退到低分辨率栅格距离场，导致**底角出现过曝亮点、下边缘锯齿毛边**。
- **正确做法（壳体拆分法）**：
  1. 可见玻璃主体使用原生 `RoundedRectangle(cornerRadius: 26, style: .continuous)` 承接 `.glassEffect(.clear, in:)`，并将顶部向上延展覆盖屏幕顶边以藏起不需要的顶部玻璃亮边；
  2. 顶部内凹耳廓（或刘海↔药丸过渡时的液桥）作为独立纯黑矢量层叠加，与顶部黑边渐变无缝衔接。

### 2.2 相邻玻璃控件的光学编组（`GlassEffectContainer`）

- **MUST**：任何水平或垂直并排的 2 个及以上液态玻璃按钮（如「输入激活码 + 立即购买」、「状态胶囊 + 关闭键」、灵动岛顶/底栏工具按钮），必须包裹在 `GlassEffectContainer(spacing: 8–10)` 中：

  ```swift
  HStack(spacing: 10) {
      secondaryGlassButton
      primaryGlassButton
  }
  .islandGlassGroup(spacing: 10) // macOS 26+: GlassEffectContainer(spacing: 10)
  ```
- 这样系统才会统一计算相邻控件间的光学折射与交互融合。

### 2.3 macOS 27 深色染色玻璃分离合成（`separatesTint`）

- 在 macOS 27 上，直接对极暗色（近黑）卡片调用 `.regular.tint(nearBlack)` 可能导致玻璃表面发浑。
- **正确做法**：深色卡片背景先以 `.background { outline.fill(tint) }` 绘制底层暗色，再在外层叠加 `.glassEffect(.clear, in: outline)`，保持边缘高光通透的同时维持暗色卡片底色纯净。

### 2.4 顶部黑边到玻璃的羽化梯度（`IslandGlassDegree`）

当顶置液态玻璃面板紧贴屏幕黑边或刘海时，在原生 `.clear` 清透玻璃之上叠加一条自上而下的深色羽化渐变，避免顶部硬折线。起点黑度、底部底染、锚定长度、过渡长度和曲线陡缓都可以自定义。**不要把某一档预设的数值写死成唯一实现。**

#### 可调参数

| 参数                    | 含义                                                                           | 范围       | 默认        |
| ----------------------- | ------------------------------------------------------------------------------ | ---------- | ----------- |
| 起始黑度 `startOpacity` | 顶部起点的黑色不透明度                                                         | `0...1`    | `1`（纯黑） |
| 底部底染 `floorOpacity` | 渐变底部保留的暗色，保证亮色壁纸上仍然可读                                     | `0...0.55` | `0.18`      |
| 锚定长度                | 从顶边起，保持起始黑度的那段高度，占壳体高度的比例                             | 自定义     | 见下方范例  |
| 羽化过渡长度            | 从起始黑度过渡到底部底染的那段高度，占壳体高度的比例                           | 自定义     | 见下方范例  |
| 曲线陡缓                | 过渡段的衰减快慢。可用 Hermite `smoothstep` 加幂次衰减；指数越大，前段掉得越快 | 自定义     | 见下方范例  |

#### 约束

- 底下必须是原生 `.glassEffect(.clear, in:)` 清透玻璃。渐变只是叠在它上面的深色遮罩，不能换成磨砂材质。
- 渐变只能从上到下，由起始黑度过渡到底部底染。
- 过渡必须平滑，不能出现色带断层。分段采样可以，但采样段数不是规范。
- 锚定长度加羽化过渡长度不应超过壳体高度。

#### 曲线范例

下面三档只用于对照，不是唯一允许的曲线。实现时不要把范例里的数值写死。

| 范例 | 起始黑度 | 底部底染 | 锚定长度 | 羽化过渡长度 | 曲线陡缓 | 看起来                                 |
| ---- | -------- | -------- | -------- | ------------ | -------- | -------------------------------------- |
| 偏透 | `1`      | `0.18`   | `6%`     | `62%`        | `2.0`    | 只有顶边一小段是黑的，大部分是清透玻璃 |
| 默认 | `1`      | `0.18`   | `36.9%`  | `48.6%`      | `1.65`   | 上半偏黑，中段羽化，下半清透           |
| 偏黑 | `1`      | `0.18`   | `70%`    | `28%`        | `1.4`    | 大部分保持深黑，只在靠近底部留一段羽化 |

这三档对应 QuotaView 当前 `degree` 为 `0.8`、`0.45`、`0.2` 时的映射。该实现里起始黑度固定为 `1`。要改起始黑度时，直接改这个参数，不要回头改范例。

### 2.5 玻璃表面文字可读性保护

- 直接漂浮在清透玻璃上的无底色文字与图标，叠加极轻文字投影（`IslandGlassTextShadow`）：
  - 暗色玻璃：`Color.black.opacity(0.32)`，`radius: 2, y: 0.5`
  - 浅色玻璃：`Color.white.opacity(0.45)`，`radius: 2, y: 0.5`
  - 降低透明度或关闭液态玻璃时自动归零（`.clear`）。

---

## 3. 四态渲染与无障碍降级矩阵

每个液态玻璃组件都必须按以下优先级完整实现四态，**严禁只写 macOS 26 分支**：

| 优先级                       | 运行条件                                                     | 渲染策略                                                                         | 描边策略                                                                                                       |
| ---------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **1. 原生液态玻璃**          | `macOS 26+` ∧ `liquidGlassEnabled` ∧ `!reduceTransparency`   | `.glassEffect(.clear/.regular.tint(t).interactive(i), in: shape)`                | 无需额外描边（由系统高光折射提供边缘）；若 `contrast == .increased` 则补 `0.5pt darkBorder.highContrastStroke` |
| **2. 旧系统材质回退**        | `macOS 14–15` ∧ `liquidGlassEnabled` ∧ `!reduceTransparency` | 清透面用 `.ultraThinMaterial`；常规面用 `.regularMaterial` + `solidTint @ 0.85`  | `0.5pt white 0.24` 轮廓                                                                                        |
| **3. 降低透明度 / 实心模式** | `reduceTransparency == true` ∨ `!liquidGlassEnabled`         | 实心填充（如主按钮纯白、次按钮 `white 0.08`、徽章 `solidFallback`、底幕 `0.98`） | `0.5pt white 0.12`（降低透明度时 `0.30`）                                                                      |
| **4. 减弱动态效果**          | `reduceMotion == true`                                       | 保持视觉材质不变，所有 hover/press 缩放锁死 `1.0`，过渡动画传 `nil`              | 同当前材质档位                                                                                                 |

---

## 4. 环境上下文传递标准

任何包含液态玻璃的独立窗口根视图（`NSWindow` / `NSHostingController`）必须显式声明以下环境键，防止非激活窗口导致玻璃熄灭或外观错乱：

```swift
RootContent()
    .environment(\.locale, preferences.locale)
    .environment(\.colorScheme, .dark)                       // 暗色浮窗固定 .dark
    .environment(\.islandGlassColorScheme, .dark)            // 玻璃前景解析色系
    .environment(\.islandLiquidGlassEnabled, usesLiquidGlass)// 响应用户材质开关
    .environment(\.islandGlassActive, true)                  // 常驻玻璃激活态
```

---

## 5. 反模式清单（NEVER）

- **NEVER** 在开启原生 Liquid Glass 的实时预览中对背景壁纸加 `black 0.42` 压暗蒙版（会扼杀玻璃的折射层次）。
- **NEVER** 将自定义多段贝塞尔 `Shape` 直接交给 `.glassEffect`。
- **NEVER** 在暗色玻璃内再套一层 `1pt` 亮灰边框卡片（应使用无框或 `0.5pt white 0.07` 单层暗色内嵌卡）。
- **NEVER** 在大段正文背后使用 `.clear` 清透玻璃（文字对比度会随桌面壁纸剧烈波动）。
- **NEVER** 遗漏 `GlassEffectContainer` 导致并排玻璃按钮边缘光学割裂。

---

## 6. 实现指导（仅 macOS 原生）

实现只走 macOS 原生路径：用 SwiftUI 的 Liquid Glass，透明窗口用 AppKit。

### 6.1 透明窗口

玻璃要折射身后的桌面，窗口本身必须透明。

- 使用无边框窗口或面板，`isOpaque = false`，`backgroundColor = .clear`，`hasShadow = false`。
- 不要给窗口再铺一层系统磨砂背景，否则清透玻璃会看起来像磨砂。
- 无边框窗口默认不能成为焦点窗口。需要点击聚焦时，覆盖 `canBecomeKey` 和 `canBecomeMain` 并返回 `true`，再用 `makeKeyAndOrderFront`。不要加 `.nonactivatingPanel`。

### 6.2 外壳分层

从下到上：

1. **清透玻璃**：在透明的占位视图上使用 `.glassEffect(.clear, in: shape)`。`shape` 必须是 `RoundedRectangle(cornerRadius:, style: .continuous)`、`Capsule` 或 `Circle`。
2. **深色羽化渐变**：叠在玻璃之上，按 [2.4](#24-顶部黑边到玻璃的羽化梯度islandglassdegree) 的可调参数生成。起始黑度、底部底染、锚定长度、羽化过渡长度和曲线陡缓都从参数读取，不要把某一档范例写死。
3. **内容**：放在渐变之上。阅读区用单层暗色内嵌卡，不要再套一层玻璃。

```swift
let shape = RoundedRectangle(cornerRadius: 26, style: .continuous)

ZStack {
    Color.clear
        .glassEffect(.clear, in: shape)

    LinearGradient(
        stops: featherStops, // 由 2.4 的可调参数生成
        startPoint: .top,
        endPoint: .bottom
    )
    .clipShape(shape)
    .allowsHitTesting(false)

    content
}
.clipShape(shape)
```

### 6.3 控件与降级

- 并排的玻璃控件包在 `GlassEffectContainer` 里。
- macOS 27 上，近黑染色不要直接 `.regular.tint(nearBlack)`。先在底层画暗色，再叠 `.glassEffect(.clear, in:)`，见 2.3。
- 四态降级按第 3 节：原生清透玻璃、旧系统材质、降低透明度时的实心填充、减弱动态效果。

---

## 附录 · 网页液态玻璃参考

网页不作为本规范的实现路径。下面这个开源项目仅供自行探索网页上的折射做法：

- [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass)：React 组件库，用 WebGL2 绘制折射透镜。

它有自己的组件和材质，其中包含磨砂玻璃。对照时仍以本规范为准：清透玻璃、深色羽化渐变、不玻璃叠玻璃。不要把它的组件或磨砂效果直接当作本规范的实现。
