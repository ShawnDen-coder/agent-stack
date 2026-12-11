# React + react-grab UI 原型样板

本目录随 Agent Stack 分发，提供最小可运行的 `Vite + React + TypeScript + Tailwind CSS + react-grab` 原型底座，用来快速完成「草图/参考块起手 → 多变体定方向 → `react-grab` 磨局部细节」闭环。

## 起步步骤

将本目录复制到目标原型路径（不要在 Agent Stack 包内直接安装依赖），然后在目标目录执行：

```sh
pnpm install
pnpm dev
```

也可使用 `npm install && npm run dev`。在 Pi 中工作时，安装依赖后直接执行 `/proto start`（或让 Agent 启动预览），Pi 会在输入框上方常驻显示真实本地 URL 与 `react-grab` 提示，并支持 `/proto open` 与 `/proto stop`。

## 日常迭代用法

1. **放原料**：把手绘轮廓截图（`sketch.png`）、Excalidraw 源文件（`sketch.excalidraw`）、参考站局部截图和提炼的风格笔记放进 `references/`。
2. **定方向**：让 Agent 在 `src/variants/` 生成 A / B / C 变体，用页面右下角悬浮切换条秒切对比（支持通过 `?variant=a` 固定当前变体）。选定后让 Agent 把视觉规范固化到 `DESIGN.md`。
3. **磨局部细节**：在浏览器悬停目标元素按 `⌘C`（Mac）/ `Ctrl+C`（Windows/Linux），将 `react-grab` 复制出的 `<selected_element>` 上下文粘贴给 Pi 或 Lody，附带一句话要求即可局部精准修改并热更新。

目录自带 `AGENTS.md`，在 Pi 和 Lody 中都会自动读取并沿用同一套协作规则。
