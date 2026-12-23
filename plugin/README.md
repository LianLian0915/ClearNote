# ClearNote 待办记事本（Antigravity 原生插件）

集成 **清单 / 看板 / 四象限 / Markdown 记事本 / 番茄钟** 的双模式效率工具。

## 在 Antigravity 中使用
- **右侧辅助面板看板**：点击 Overview > Plugins 或输入“打开 ClearNote 待办看板”。
- **左侧全局全屏页**：从左侧栏 Plugins 中打开 **ClearNote 待办记事本**。
- **对话内今日简报**：输入 `/todo-notepad` 或“显示今日待办简报卡片”。

## 数据共享与同步
- 默认与独立桌面应用实时共享同一份本地文件：`~/.clearnote-todo/data.json`。
- 如需自定义目录，可设置环境变量 `CLEARNOTE_DATA_DIR`。
- 零第三方 npm 依赖，直接复用 Antigravity 内置 Node.js 运行时。
