# TASKS.md — 任务清单

## 已完成

- [x] 调研：官方插件目录 + 已装清单，确认无现成插件覆盖「轮内断线自动续」
- [x] 源码验证：agent/request-error 瀑布、scopeTarget 事件可达性、同轮重试不加轮
- [x] host 半边：层1 同轮同步重试（零加轮）
- [x] host 半边：永久失败识别（quota/欠费/鉴权/model not found）
- [x] host 半边：层2 自动续跑（默认关，autoContinue 开关）
- [x] host 半边：同源配置路由 /auto-resume/config（GET/POST 热生效）
- [x] client 半边：设置页「自动续跑」分区
- [x] selftest.mjs 11/11 通过；两半语法校验通过
- [x] 接入 desktop profile（junction 安装；依赖已改为 Release 直链）
- [x] 工程文档：AGENTS.md / DECISIONS.md / PROJECT_STATE.md / TASKS.md / CHANGELOG.md
- [x] GitHub 推送（389377616/dsh-auto-resume）+ Tag `dsh-auto-resume_v0.2.0` / `_v0.2.1` / `_v0.2.2` + Release
- [x] Release 资产：`dsh-auto-resume.tgz`（直链安装）+ `dsh-auto-resume_v0.2.1.zip`（带版本名）

## 待办

- [ ] 重启 dsh 后实测：设置页渲染、保存热生效、真实故障下的行为
- [ ] （可选）pnpm install 成功后确认 node_modules 直链落地（junction 可删）
