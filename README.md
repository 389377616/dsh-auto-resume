# dsh-auto-resume

网络或模型请求临时失败时自动续跑，不用手动发「继续」。

## 两层机制

**第一层：同轮同步重试（零加轮）**

模型请求失败走 `agent/request-error` 瀑布。核心 `llm-retry` 先按其 provider 策略重试；当它放弃（策略耗尽或该 provider 没配策略）时，本插件接管：对临时性失败（网络错误、429、5xx、超时、overloaded 等）退避后返回 `{kind:"retry"}`——循环在**同一轮同一 step** 内重发完全相同的请求。`turn/start` / `step/start` 每步只记一次，所以轮数一步不加。

**第二层：自动续跑指令（可选，默认关闭）**

同轮重试预算耗尽、整轮仍失败时，延迟 `continueDelayMs` 后自动 `agent.followup(续跑指令)`。默认 `autoContinue: false`——临时失败仍会先靠第一层原地重试；这一层只在你想「完全不用管」时打开。

## 永久失败：立刻停下，等你手动介入

额度耗尽、欠费、鉴权失败、模型不存在这类失败，重试再多次也不会成功——插件识别到（失败码 + 消息里的 quota/额度/余额/insufficient 等措辞）后**直接放行**，整轮立刻结束交给你。你可以换模型、改配置，然后手动重试。**不会自动加轮。**

## 配置

**推荐入口：设置页。** 设置 → 「自动续跑」分区，改完**热生效**（host 半边注册了同源路由 `/auto-resume/config`，无需重启 dsh）。可改：同轮重试次数、自动续跑开关与上限、退避参数、临时/永久失败的关键词表。

**备选入口：YAML**（初始值，重启后恢复）。配置文件：

```
cordis.patch.yml
```

| 键 | 默认 | 说明 |
|---|---|---|
| `maxSameStepRetries` | 8 | 同轮同步重试次数上限 |
| `baseDelayMs` / `maxDelayMs` | 2000 / 60000 | 退避基数与上限（指数） |
| `autoContinue` | false | 层2开关：重试耗尽后是否自动发续跑指令 |
| `maxAutoContinues` | 3 | 自动续跑次数上限（防死循环） |
| `continueDelayMs` | 15000 | 续跑指令延迟（等失败轮落定） |
| `transientCodes` | 见源码 | 视为临时的失败码（小写子串匹配） |
| `permanentCodes` / `permanentHints` | 见源码 | 视为永久的失败码与消息措辞 |
| `matchMessage` | true | 是否同时扫失败消息文本 |
| `language` | zh | 续跑指令语言 |

## 安装

放入 profile 依赖并加 bundle，然后重启 dsh：

```json
"dsh-auto-resume": "E:/DSH/dsh-auto-resume"
```

```yaml
- insert:
    - id: auto-resume
      name: 'dsh-auto-resume'
      config:
        maxSameStepRetries: 8
        autoContinue: false
```
