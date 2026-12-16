# PROJECT_STATE.md — 当前项目状态

## 版本：v0.2.2（2026-12-16）

### 已完成

- host 半边：瀑布监听（层1 同轮同步重试零加轮）、永久失败识别、层2 自动续跑（默认关）
- 同源配置路由 `/auto-resume/config`（GET 读 / POST 写，热生效）
- client 半边：设置页「自动续跑」分区（settings.section 槽位）
- `selftest.mjs` 分类自测 11/11 通过；两半 `node --check` 通过
- 已接入本机 desktop profile（junction 安装，依赖与 bundles 清单已登记）

### 已验证

- 事件可达性（无 scope 标签的监听器收到 agent 作用域事件）✓
- 瀑布顺序（核心 llm-retry 先决策，插件后接管）✓
- 同轮重试不加轮数（turn/start 每步只记一次）✓
- YAML 结构、模块加载、语法 ✓

### 待验证（需重启 dsh 后实测）

- 设置页分区渲染与保存热生效
- 真实网络故障下的同轮重试行为
- 额度失败时的「停下等手动介入」行为

### 已知限制

- 网页搜索工具余额不足（402），市场索引在线拉取失败——市场上是否有同类插件未能核实
- pnpm install 因 GitHub release 网络故障失败，profile 用 junction 兜底安装；后续 pnpm install 成功时会重建 node_modules 链接（junction 与 pnpm 链接并存不影响解析）
