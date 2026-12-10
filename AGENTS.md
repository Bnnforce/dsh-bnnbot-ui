# AGENTS.md — 给 AI 的仓库说明

这是 DSH 的**面板插件**（服务端路由 + 浏览器端设置页）。

## 结构

```
lib/index.js        插件入口：注册端点、注入令牌、挂 client
lib/routes/*.js     每个文件一类端点（auth/data/paths/tasks/plugins/...）
client/settings.js  浏览器端 UI（h() 手写，无框架）
test/               单测（harness.mjs 是自研极简测试器）
scripts/check.mjs   一键自检
```

## 硬规则

- 端点必须过 `guarded()`：令牌 + 本机回环 + 同源，缺一不可。
- 响应统一 `{ok, data}`（前端 `api()` 只返回 `data`）。**不统一会出 undefined 报错**。
- 写操作必须写审计（`bridge.audit.write`）。
- 不在面板里实现业务逻辑：改路径/任务都走业务插件的管理桥（`bnnbot.admin.v1`）。
- 新增端点要同时更新：`lib/index.js` 注册 + `verify-ui-routes.mjs` 断言 + FEATURES.md。

## 命令

```bash
node scripts/check.mjs   # 自检
node test/run.mjs        # 用例
```

## 不要做

- 不要把整个响应 `{ok, data}` 返回给前端（前端只吃 data）。
- 不要绕过业务插件直接读写数据文件（会绕开锁与权限）。
- 不要在前端引用未定义的变量（0.3.1 的 404 就是这么来的）。
