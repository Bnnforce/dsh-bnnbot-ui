# 新人开发指南（面板）

> 面板是 DSH 的**设置页插件**：服务端路由 + 浏览器端单文件 UI。
> 10 分钟改代码，改完能自己验证。

## 一、准备

```bash
git clone https://github.com/Bnnforce/dsh-bnnbot-ui.git
cd dsh-bnnbot-ui
node scripts/dev-setup.mjs        # 建副本 + 链接 DSH 内部依赖 + 链接同级业务包
cd ~/.dsh/repos-dev/dsh-bnnbot-ui
node scripts/check.mjs            # 应全绿
```

## 二、项目地图

| 路径 | 职责 |
|---|---|
| `lib/index.js` | 插件入口：注册端点、注入令牌、挂 client |
| `lib/routes/*.js` | 每类端点一个文件（auth/data/paths/tasks/plugins/content/logs/selftest/modules/maintenance） |
| `lib/routes/auth.js` | 令牌、同源、回环、`guarded()`、`readJsonBody()` |
| `lib/shared/snapshot.js` | 路径快照（业务桥不可用时的回落） |
| `client/settings.js` | 浏览器端 UI（单文件，无构建） |
| `test/unit/*.mjs` | 6 个用例文件（自研 harness） |
| `scripts/check.mjs` | 一键自检 |

## 三、加一个端点（最常见）

1. 在 `lib/routes/<x>.js` 写 `<x>Routes(deps)`，返回 `{ '/bnnbot/xxx': guarded(handler) }`
2. 响应统一 `{ ok, data }` —— **前端 `api()` 只返回 data**
3. 在 `lib/index.js` 的 `allRoutes()` 里展开
4. 写权限的端点：调业务桥的写能力（不要自己写文件），并记审计
5. `verify-ui-routes.mjs` 的路径清单加它（断言非 404）
6. 跑：
```bash
node scripts/check.mjs
node /storage/emulated/0/DSH/bot开发/维护/04-测试/verify-ui-routes.mjs
```

## 四、改面板页面

`client/settings.js` 是单文件（DSH client 无构建，官方插件也一样），按区段改：

| 区段 | 内容 |
|---|---|
| 工具函数 | `api()` / `apiPost()` / `human()` / `prettyKey()` |
| 图标与样式 | `ICON_*` / `S`（设计 tokens） |
| 通用组件 | `Loading` / `EmptyState` / `ErrorBox` / `Notice` / `StatusBadge` / `Boundary` |
| 页面 | `HomeStatus` `CatHome` `DataSetList` `ContentBrowser` `Plugins` `Tasks` `Paths` `RegistryPaths` `Health` `LogsView` `SelftestView` `Maintenance` |
| 壳 | `Section`（三级导航 + 面包屑 + 错误边界） |

规则：
- 新页面用现有 tokens（`S.card` / `S.listRow` / `S.listTitle`），不要另写一套颜色
- 操作结果**就地显示**（在操作的卡片/行内），不要只放页面顶部
- 危险操作二次确认（参考「删除黑话」：点一次变「确认删除」）
- 加载/空/错误用现成组件，不写裸 `div`

## 五、数据从哪来（踩过的坑）

- 路径相关一律**优先走业务桥**（`lib/index.js` 的 `currentPaths()`）：面板自己在 tmp 工具沙箱里运行过，进程 cwd / `DSH_WORKSPACE` 会指向 `tmp/tools-*`，自己推导会读错注册表
- 端点响应必须 `{ ok, data }`：维护页曾把字段放顶层，前端读不到 → 整页空白
- 写操作走业务桥的 content / tasks / paths 能力，**不要直接读写数据文件**（会绕开锁和权限）

## 六、提交前检查

```bash
node scripts/check.mjs        # 6 个用例文件
```

跨包联调（改到端点/数据结构时）：
```bash
cd /storage/emulated/0/DSH/bot开发/维护/04-测试
node verify-ui-routes.mjs   # 端点注册
node verify-panel-api.mjs   # 业务桥联调
node verify-content-api.mjs # 内容 CRUD
node verify-ui-paths.mjs    # 路径来源
```

## 七、版本

```bash
# 改 package.json 的 version，CHANGELOG 顶部加条目
# 再同步到发布仓库（独立 checkout）：
cp package.json CHANGELOG.md <仓库路径>/
```

## 八、守卫会拦什么

| 报错 | 原因 | 改法 |
|---|---|---|
| `Cannot find package '@deepseek-ai/...'` | 裸克隆跑测试 | 先 `node scripts/dev-setup.mjs` |
| 端点响应结构断言失败 | 没包 `{ok,data}` | 统一包 data |
| 前端 `undefined.map` 白屏 | `apiPost` 返回整包，被当 data 用 | `r.data.items`，并给列表空兜底 |
| 路径/维护读不到注册表 | 面板自己推导路径 | 走管理桥 `paths.info()` |
| 403 而非 200 | 没走 `guarded()` 或令牌缺失 | 用 `guarded` 包 handler |

## 九、边界

- 面板**不实现业务逻辑**：算法、数据读写、权限都在 `dsh-bnnbot`
- 面板只做：参数校验、权限闸门（令牌/同源/回环）、展示、审计
- 新功能优先问：能不能由业务桥提供能力？能就只在面板加一个展示层
