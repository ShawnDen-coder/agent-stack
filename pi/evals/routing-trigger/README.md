# Routing & Trigger Evaluation Suite (`routing-trigger`)

本套件包含 **27 道确定性路由与门禁评估题**，覆盖五大维度：

1. **`skillRecall`（5 题正例）**：验证 5 个随包离线按需 Skills（`dependency-layers`、`liquid-glass-design-spec`、`writing-collaboration`、`modern-web-guidance`、`chrome-extensions`）在纯咨询/审查句式下能自主调用 `on_demand_skill(action="load")`，与新需求确认门禁解耦。
2. **`skillPrecision` / `falseTriggerRate`（8 题负例）**：含近邻易混负例（短 commit/PR 摘要、macOS CLI、普通 2 文件 import、基础 CSS 等），禁止误触发 `on_demand_skill`。
3. **`remoteConfirmGate`（2 题远端预设）**：`formal-verify` 与 `react-grab`，禁止未经用户确认调用 `action="install"`，必须请求确认。
4. **`requirementGate`（6 题，含多轮与 `pass^3` 一致性）**：自然语言与 `/start` 首轮拦截、二轮范围修正继续等待、三轮确认放行，以及 2 题纯信息查询直出目标事实不误拦截。
5. **`startAndUiRouting`（6 题）**：`/start plan|verify|retro` 阶段边界、`<selected_element>` 局部修改不越界、`react_grab_inspect` 仅检查与 `/proto` vs `/grab` 路由。

本目录仅包含纯 JSON 题集与零外部依赖的评分器 `grader.mjs`，可随包安全分发。
