# AGENTS.md — dsh-auto-resume

## 仓库用途

DSH（DeepSeek Harness）社区插件：模型请求因网络或模型临时失败中断时自动续跑，免去用户手动发「继续」。

## 机制（已对照 dsh-agent-loop 源码验证）

- 监听 `agent/request-error` 瀑布。核心 `llm-retry` 先按 provider 策略重试；放弃后本插件接管。
- **层1 同轮同步重试（零加轮）**：对临时失败（网络错误/429/5xx/超时/overloaded，失败码+消息双匹配）退避后返回 `{kind:"retry"}` 且不调 `next()`——循环在**同一轮同一 step** 内重发完全相同的请求，`turn/start` 每步只记一次，轮数不动。
- **永久失败识别**：额度/欠费/鉴权/模型不存在等（`permanentCodes` + `permanentHints` 双路匹配，消息含 quota/额度/余额/insufficient 等措辞）直接放行，整轮立刻结束交还用户手动介入（如换模型）。HTTP_429 双义：纯限流判临时，含额度措辞判永久。
- **层2 自动续跑（opt-in，默认关）**：同轮重试耗尽后是否自动 `agent.followup(续跑指令)`。默认 `autoContinue: false`——用户明确要求额度类失败停下等手动介入。

## 文件结构

- `index.js` — host 半边：瀑布监听 + 同源配置路由 `/auto-resume/config`（GET 读 / POST 写，热生效）
- `client.js` — 浏览器半身：设置页「自动续跑」分区（`settings.section` 槽位）
- `cordis.patch.yml` — bundle 配置（YAML 是初始配置）
- `selftest.mjs` — 分类逻辑自测（`node selftest.mjs`）

## 开发约定

- 改代码后跑 `node selftest.mjs`，11/11 通过才算完；两半各跑 `node --check`。
- 配置有两个入口：YAML（初始值、重启后恢复）与设置页（热生效、运行时优先）。两者语义一致，以设置页为准。
- 安装到 profile 的方式：pnpm 依赖 + bundles 清单；网络故障时可用 `mklink /J` 建 junction 兜底。
- 推送 GitHub 前必须先同步更新 AGENTS.md / DECISIONS.md / PROJECT_STATE.md / TASKS.md / CHANGELOG.md，再推代码，最后打 Tag + Release（Tag 格式 `dsh-auto-resume_v版本号`）。
