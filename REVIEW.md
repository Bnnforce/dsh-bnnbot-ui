# 交付前审查（REVIEW）

> 依据 AGENTS.md §8.5。每项写证据，不写「应该没问题」。

| # | 检查项 | 状态 | 证据 |
|---|---|---|---|
| 1 | LICENSE 与声明一致，第三方已记录 | ✅ | `LICENSE`(MIT)、`THIRD-PARTY.md` |
| 2 | 无真实个人数据/密钥 | ✅ | `check-opensource.mjs` → 0 问题 |
| 3 | 无硬编码个人路径 | ✅ | 同上；路径全部来自路径快照/注册表 |
| 4 | 权限最小化 | ✅ | 端点需令牌 + 本机回环 + 同源；写操作记审计 |
| 5 | 隐私说明完整 | ✅ | `PRIVACY.md` |
| 6 | 调试开关/测试端点关闭 | ✅ | 无测试端点；诊断只读 |
| 7 | 测试数据与生产隔离 | ✅ | 单测用临时目录；联调脚本用临时工作区 |
| 8 | 干净环境跑通 check | ✅ | `node scripts/check.mjs` 全绿（6 用例文件） |
| 9 | README 安装/使用/卸载/已知限制 | ✅ | `README.md` 五节齐全 |
| 10 | CHANGELOG 有当前版本 | ✅ | 0.5.0 |

## 已知限制

- 插件启用状态**只读**：改开关要写 cordis.patch.yml + 重启，面板不做
- 读偏好 / 数据根只展示，不提供在线切换（要重启）
- 语义召回、投票等 QQ 交互能力不在本包
- 任务「测试」实际执行的是真实任务（会写数据），不是 mock

## 复核方式

```bash
node scripts/check.mjs
node /storage/emulated/0/DSH/Bot/scripts/check-opensource.mjs
node /storage/emulated/0/DSH/Bot/scripts/qqbot-preflight.mjs
node /storage/emulated/0/DSH/bot开发/维护/04-测试/verify-admin-api.mjs
node /storage/emulated/0/DSH/bot开发/维护/04-测试/verify-ui-routes.mjs
```
