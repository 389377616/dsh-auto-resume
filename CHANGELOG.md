# CHANGELOG.md

## v0.2.2 — 2026-12-16

- Release 资产上传：`dsh-auto-resume.tgz`（不带版本名，直链安装用）与 `dsh-auto-resume_v0.2.1.zip`（带版本名）
- profile 依赖规范改为 `https://github.com/389377616/dsh-auto-resume/releases/latest/download/dsh-auto-resume.tgz`

## v0.2.0 — 2026-12-16

- 新增设置页配置分区（client 半边）：设置 → 「自动续跑」，改完热生效无需重启
- host 半边新增同源配置路由 `/auto-resume/config`（GET 读 / POST 写）
- 层2 自动续跑改为默认关闭（`autoContinue: false`）：额度类失败停下等手动介入，不自动加轮
- 新增永久失败识别（`permanentCodes` / `permanentHints`）：quota/欠费/鉴权/model not found 等直接放行整轮结束
- HTTP_429 双义处理：纯限流判临时重试，含额度措辞判永久停下
- 新增 selftest.mjs（分类逻辑自测，11/11 通过）

## v0.1.0 — 2026-12-16

- 初版：层1 同轮同步重试（零加轮）+ 层2 自动续跑
- 接入 desktop profile
