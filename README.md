# ClearNote — 双模式 TODOList & Markdown 记事本

**ClearNote** 是一款参考主流效率软件（Things / Todoist / 滴答清单）设计的零依赖本地效率应用，同时支持：

1. **Google Antigravity 看板插件（MCP App）**：原生支持右侧辅助面板（`aux_pane`）、左侧全屏页（`global`）与对话内今日简报卡片。
2. **独立桌面应用**：通过本地 HTTP/SSE 服务 + Chromium `--app` 无地址栏窗口（或可选 Electron 壳）独立开启。

两端**实时共享同一份本地数据文件**（`~/.clearnote-todo/data.json`），零云端依赖、零第三方运行时 npm 依赖。

---

## 核心功能

- **四合一视图切换**：
  - **清单视图**：支持逾期 / 今日 / 已完成分组，动画勾选、优先级色环、子任务进度条、拖拽排序。
  - **看板视图**：待处理 / 进行中 / 已完成三列看板，支持拖拽跨列、列内快速添加与窄栏移动按钮。
  - **四象限矩阵**：重要且紧急 / 重要不紧急 / 紧急不重要 / 不重要不紧急，支持拖拽重新分类。
  - **Markdown 记事本**：编辑 / 分栏 / 预览三模式、格式工具栏、预览区直接勾选 `- [ ]` 复选框自动回写、置顶与底色卡片、一键“转为待办任务”。
- **自然语言快速录入**：
  - 标签：`#工作` `#评审`
  - 优先级：`!p1` / `!1` / `!紧急`、`!p2` / `!重要`、`!p3` / `!中`、`!p4`
  - 截止日期：`@今天`、`@明天`、`@后天`、`@下周一`..`@下周日`、`@2026-12-31`
  - 清单归类：`+工作`、`+个人`、`+收集箱`
  - 周期重复：`~每天`、`~工作日`、`~每周`、`~每月`（完成时自动生成下一期任务）
- **内置番茄钟**：25 分钟专注 / 短休 / 长休，支持绑定任务自动累加番茄数，完成时播放温和提示音。
- **全局命令面板（`Ctrl+K` / `Cmd+K`）**：跨任务、笔记实时检索与快捷操作。
- **跨端实时同步**：独立应用通过 SSE 监听 `data.json` 变化即时刷新；AGY 看板在聚焦/可见时静默比对 `revision`。
- **完整备份与主题**：支持亮色纸感 / 深色护眼 / 跟随宿主主题，导出今日待办 Markdown，JSON 备份导出与导入。

---

## 快速使用

### 1. 构建单文件 UI 与自包含插件包
```bash
npm run build
```

### 2. 作为独立桌面应用开启
```bash
# 自动唤起无地址栏桌面窗口（Chrome / Edge / Chromium --app）
npm start

# 或仅启动后台服务不自动弹窗
npm run start:headless
```
也提供了双击启动脚本：
- macOS：`scripts/start-app.command`
- Linux：`scripts/start-app.sh`
- Windows：`scripts/start-app.bat` 或无黑框版 `scripts/start-app.vbs`

#### 可选：使用 Electron 打包原生桌面端
进入 `src/desktop/` 目录，安装可选的 `electron` 开发依赖后运行 `npm start` 即可获得带原生菜单与全局快捷键（`Ctrl/Cmd+Shift+T`）的桌面客户端。

### 3. 安装为 Google Antigravity 看板插件
```bash
# 校验并安装
npm run validate
agy plugin install ./plugin
```
或直接运行一键脚本：
- macOS / Linux：`bash scripts/install-agy-plugin.sh`
- Windows PowerShell：`./scripts/install-agy-plugin.ps1`

安装后在 Antigravity App 中：
- 从右侧 **Overview > Plugins** 打开「ClearNote 待办看板」；
- 从左侧 **Plugins** 全屏打开「ClearNote 待办记事本」；
- 在对话中输入 `显示今日待办简报卡片` 或 `/todo-notepad`。

---

## 跨电脑整包迁移与备份

ClearNote 支持带 **SHA-256 校验**的完整迁移包（`.clearnote.json`），涵盖全部清单、任务、子任务、Markdown 笔记、番茄钟记录与设置：

- **界面操作**：点击左下角设置图标 →「跨电脑整包导出与导入」→ 导出完整迁移包（自动保存到本机 `Downloads` 或备份目录，同时提供「复制路径」与「复制备份 JSON」）；在另一台电脑支持**合并导入**（保留已有数据并按清单名自动去重映射）或**覆盖导入**（导入前自动在 `backups/pre-import-*.json` 生成安全备份），可通过文件选择、粘贴 JSON 或本机绝对路径导入。
- **命令行操作**：
  ```bash
  # 导出迁移包
  npm run export-backup -- --out ./backups

  # 在另一台电脑导入（默认 merge 合并，也可用 --mode replace 覆盖）
  npm run import-backup -- /path/to/clearnote-backup-xxxx.clearnote.json --mode merge
  ```
- **MCP 工具**：`export_backup` / `import_backup` 可直接由 Antigravity 或其他接入的智能体调用。

## 数据存储与环境变量

- 默认共享文件路径：`~/.clearnote-todo/data.json`
- 如需指定自定义路径，请设置环境变量：`CLEARNOTE_DATA_DIR=/path/to/dir`
- 如果当前环境家目录不可写，MCP 插件会自动回退到 `${PLUGIN_DATA}` 目录。

---

## 开发与校验

```bash
npm run build      # 打包单文件 UI 与同步 plugin/lib/
npm run validate   # 严格校验 plugin.json、MCP stdio 握手、CSP 外链审计
npm test           # 运行全部自动化单元测试
```

## 许可证

MIT License
