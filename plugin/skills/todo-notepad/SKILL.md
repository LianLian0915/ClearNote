---
name: todo-notepad
description: >-
  使用 ClearNote 管理 TODOList 待办任务、看板、四象限、Markdown 记事本与番茄钟专注记录。
  当用户提到打开待办看板、记笔记、添加/完成/查询待办任务、今日简报或清单管理时使用。
---

# ClearNote 待办记事本技能

你可以通过本插件内置的 MCP 工具直接读写用户的 ClearNote 本地数据（与独立桌面应用实时共享 `~/.clearnote-todo/data.json`）：

## 常用交互入口
1. **完整看板界面**：调用 `open_todo_board`（支持可选 `view`、`layout`、`listId`、`query`）。在 Antigravity App 中会打开右侧辅助面板（Aux Pane）或全屏视图。
2. **对话内今日简报卡片**：调用 `today_brief`，直接在对话中展示今日进度环、重点待办勾选列表和置顶笔记摘要。

## 数据操作工具
- **查询**：`get_workspace_state`、`list_tasks`、`list_notes`
- **任务**：`create_task`（标题支持 `#标签` `!p1~!p4` `@今天/@明天/@YYYY-MM-DD` `+清单名` `~每天/~工作日/~每周/~每月`）、`update_task`、`toggle_task`（重复任务完成时自动生成下次任务）、`delete_task`
- **笔记**：`create_note`、`update_note`、`delete_note`（支持完整 Markdown 与 `- [ ]` 复选框）
- **清单与番茄钟**：`manage_list`（create/update/delete）、`record_pomodoro`
- **跨电脑整包迁移**：`export_backup`（生成带 SHA-256 校验的 `.clearnote.json` 到本机 Downloads/备份目录）、`import_backup`（支持 `merge` 合并保留本机数据或 `replace` 覆盖并自动留安全备份）

## 使用原则
- 添加或修改任务/笔记后，简要反馈标题、优先级与截止日期；若用户想直接拖拽或编辑长笔记，主动调用 `open_todo_board`。
- 不要暴露或覆盖未提及的任务与笔记；删除操作默认使用软删除（回收站，`permanent: false`）。
