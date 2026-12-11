# CHANGELOG

## 0.8.0 — 2026-12-11

### 新增：首页状态中心 + 插件一键更新

- 首页顶部 4 张状态卡：任务（运行中/停止）、插件（已装 n/5、可更新数）、注册（条目、未落盘）、体检（异常项）。点卡片直接进对应管理页。
- 插件页：可更新的插件出现「更新」按钮（二次确认，执行 `pnpm add <pkg>@latest`，完成后提示重启）。
- 只允许白名单包；`link:` / `file:` 本地安装的包拒绝（提示从仓库更新）。

### 丰富二级/三级

- 二级数据集带图标；三级条目带类型徽章（MD/JSON/JSONL）+ 大小 + 时间。

## 0.7.1 — 2026-12-11

### 修：图标居中 / 概览间距 / 中文化 / 折叠搜索

- 返回与刷新改用 SVG 图标，44×44 按钮内绝对居中
- 概览：数据根卡片 + 分区 2 列网格，间距统一 10~12
- 路径管理/维护/Kinds 的英文说明改中文（内容/配置/状态/日志/缓存、按群/按人、写入方）
- 任务中心按类型分组（生成类/维护类/其他），可收起展开
- 内容列表加搜索框；超过 30 条分页，「显示更多」每次 +50

## 0.7.0 — 2026-12-11

### 改：现代化视觉统一

- 设计 token 统一：卡片圆角 14、按钮/输入高 38~44、间距 10~16、列表行 60px
- **返回键加大到 44×44**（原来只有文字大小），顶部导航改成「返回 + 标题 + 面包屑」
- 一级分类：2 列大卡片（图标 24 + 标题 16 + 描述 11），半透明底、无边框
- 二级/三级：统一行式列表（60px、分隔线、右箭头）
- 按钮/输入框/文本域统一圆角与高度；胶囊式 tab
- 所有页面（概览/任务/路径/插件/维护/日志/自测）共用同一套 token，观感一致

## 0.6.5 — 2026-12-11

### 自测页显示统计

「系统 › 自测」显示 `passed/total` 与跳过数，逐项 ✓/✗；说明改为 12 项清单。

## 0.6.4 — 2026-12-11

### 加：错误边界

任何一页渲染抛错时只显示「这个页面出错了：<原因>」，不再整页白屏。
（根因：0.6.2 的自测页读错 `apiPost` 返回结构，0.6.3 已修；这是兜底。）

## 0.6.3 — 2026-12-11

### 修：运行自测后整页白屏

`SelftestView` 把 `apiPost` 的返回值当成 `data` 用（`res.items`），
实际返回的是整包 `{ok, data:{ok, items}}` ⇒ `undefined.map` 抛错 ⇒ React 整棵子树卸载 ⇒ 白屏。

改为读 `res.data.items`，并给列表加空兜底。

## 0.6.2 — 2026-12-11

### 修：二级/三级列表重做（可点、不溢出）

- 二级（数据集）与三级（条目）改为**行式列表**：整行可点、48px 高、右侧箭头、分隔线
- 条目名截断（openid 显示前 8 位 + …），大小/时间放到副行，不再把行撑出屏幕
- 编辑页文本域改用 rows=14，去掉复杂样式合并
- 补回被误删的 `prettyKey` / `RegistryPaths` / `Health` 组件（缺一个就白屏）

### 自检

新增 `check-client-refs.mjs` 静态检查：组件与样式引用必须都有定义。

## 0.6.1 — 2026-12-11

### 改：首页与插件页

- 首页：一级分类改成 2 列网格卡片（图标 + 标题 + 描述），不再是一列文字
- 插件页：只列**我们自己的 5 个插件**（QQ 上游 / Bnn 主插件 / 面板 / 扩展包 / 哔哩哔哩），
  显示「已装 / 未装 / 可更新」、本地版本、npm 最新版；「检测更新」按钮强制重查（缓存 10 分钟）
- 内容列表：长文件名（openid.md）不再挤出屏幕 —— 截断成 `FFB0C015…`，
  完整名放 title 提示；元信息（大小/时间）只保留大小

### 说明

npm 未发布的包（dsh-bnnbot / dsh-bnnbot-ui / bnn-custom）最新版显示「—」，属正常。

## 0.6.0 — 2026-12-11

### 改：面板改成三级界面

```
一级：记忆 / 群史 / 人物 / 积分与玩法 / 系统
  ↓
二级：分类下的数据集（群记忆、群友小传、消息存档…）
  ↓
三级：条目列表 → 查看 / 编辑 / 删除（软删，可恢复）
```

- 顶部面包屑 + 返回，最多三步
- 编辑：markdown 文本域；JSON 保存前校验
- 删除：二次点击确认，移到 archive/trash，可恢复
- 系统分类：概览体检 / 任务中心 / 路径管理 / 插件 / 维护 / **日志** / **自测**

### 新增端点

`GET /bnnbot/content/list|read`、`POST /bnnbot/content/write|remove|restore`、
`GET /bnnbot/logs/list|read`、`POST /bnnbot/selftest`。

## 0.5.1 — 2026-12-11

### 修：路径/维护端点读错注册表

面板在 DSH 工具沙箱里运行时 `process.env.BNN_WORKSPACE_ROOT` 可能指向 `tmp/tools-*`，
导致 `derivePaths()` 推出错误工作区，路径管理与维护页报「读不到注册表」。

改为：`currentPaths()` / `currentRegistry()` **优先走业务插件管理桥**
（`bnnbot.admin.v1.paths.info()` / `paths.registry()`），桥不在才回落快照/推导。

新增 `verify-ui-paths.mjs`（8 项断言）验证来源为 plugin 且 check 通过。

## 0.5.0 — 2026-12-10

### 管理台全面化（主人要求「能管的都要能管」）

| 区域 | 能做什么 |
|---|---|
| 任务中心 | 调度器**总启停**、单任务启停、改周期、立即执行、**运行历史**、刷新 |
| 路径管理 | 快照路径表 + **注册表路径可编辑**（保存即生效，写前自动备份到 archive/bak/registry/）+ 路径体检 |
| 概览 | 数据统计 + **体检**（8 项：注册表/路径/写权限/模型/事件桥/调度器/任务状态/日志）+ **最近管理操作** |
| 插件 | 各插件启用状态（只读，来自 cordis.patch.yml） |
| 维护 | 过期文件清理（可恢复） |

### 新端点

- `POST /bnnbot/tasks` 支持 start / stop / history
- `GET/POST /bnnbot/paths/registry`（注册表路径读写）
- `GET /bnnbot/paths/registry/check`（路径体检）
- `GET /bnnbot/status` `/bnnbot/diagnose` `/bnnbot/audit`

### 测试

`verify-admin-api.mjs` 33 项、`verify-ui-routes.mjs` 17 项全通过；
面板包用例 6 文件通过。

## 0.4.0 — 2026-12-10

### 改：面板信息架构（主人要求）

设置主菜单项从「用户数据」改为 **「Bnn 机器人」**，进去是一级分区：

| 分区 | 内容 |
|---|---|
| 概览 | 数据总量、分区统计、条目数 |
| 任务中心 | 5 个任务的开关/周期/上次结果，可立即执行 |
| 用户数据 | 各数据类型与文件清单 |
| 路径管理 | 路径表 + 一致性检查 + 数据根/读偏好 |
| 插件 | 各插件启用状态（只读，来自 cordis.patch.yml） |
| 维护 | 过期文件清理（移到归档，可恢复） |

### 修：任务页报 `Cannot read properties of undefined (reading 'tasks')`

前端 `api()` 只返回响应里的 `data` 字段，而 `/bnnbot/tasks` 之前直接返回 `{ok,tasks}`。
已统一为 `{ok, data:{tasks}}`（POST 也一样），与 data/paths 端点风格一致。

### 新增：`GET /bnnbot/plugins`

读 profile 的 `package.json` + `cordis.patch.yml`，列出各插件与启用状态。
**只读**：不写 patch，避免面板误点把机器人停掉。

### 测试

新增 `plugins-route.test.mjs`（5 条）：包名→id 规则、patch 三种状态、缺 profile 报错、端点返回。
用例 5 → 6 文件。

## 0.3.1 — 2026-12-10

### 修：面板「用户数据」等页面全部 404

根因：`lib/index.js` 注册路由时写了 `tasksRoutes({ guarded, readJsonBody, sendJson, logger })`，
但 `guarded` / `readJsonBody` **在该作用域里不存在** ⇒ effect 抛 ReferenceError
⇒ 除 `/bnnbot/handshake` 外的所有端点都没挂上 ⇒ 面板请求全部 404。

修法：
- `auth.js` 增加 `readJsonBody`（唯一实现，4KB 上限）
- `tasksRoutes` 自己从 auth 导入 `guarded/sendJson/readJsonBody`，参数注入仅供测试
- `maintenance.js` 删掉本地 `readBody`，改用 auth 的
- `index.js` 改为 `tasksRoutes({ logger })`

新增 `verify-ui-routes.mjs`：模拟 apply，断言 8 个端点都注册且非 404。

## 0.3.0 — 2026-12-10

### 新增：任务中心面板

- 新端点 `GET/POST /bnnbot/tasks`（读业务插件的管理桥；桥不在返回 503，不静默成功）
- 新端点 `GET /bnnbot/paths/info`（真实数据根 + readPrefer；桥不在时明确标注）
- 新 tab「任务」：任务列表（周期/上次结果/开关）、立即执行、启用停用

### 测试

新增 `tasks-route.test.mjs`（6 条）：无桥 503、GET 列表、run/configure 透传、参数校验、桥完整性。
用例 4 → 5 文件。

## 0.2.4 — 2026-12-10

### 上架元数据

补 `repository` / `homepage` / `bugs`（原缺，npm 与 GitHub 上架需要）。

## 0.2.3 — 2026-12-10

### 去重

`fakeRes` 在三个测试文件各有一份，提到 `test/helpers.mjs` 共用（包内重复检查 0 错误）。

## 0.2.2 — 2026-12-10

### 文档

README 补「卸载」章节（原缺，开源清单第 9 项要求安装/使用/卸载/已知限制齐全）。
明确本包不落盘业务数据、卸载不删数据。

## 0.2.1 — 2026-12-10

### 开源合规

补 `THIRD-PARTY.md`（原先缺，开源清单第 1 项就不达标）。
列明宿主提供的 peer 依赖与「可选依赖 dsh-bnnbot」的分工。


## 0.2.0 — 2026-12-10

### 新增：维护页（面板管得起数据了）

- 端点 `GET /bnnbot/data/maintenance`（扫）与 `POST`（`{"apply":true}` 执行）
- 面板新增第四页「维护」：扫描结果 + 两次确认后才清理
- **面板不实现清理逻辑**：动态载入业务包的 `data/maintenance.js`，避免两份实现漂移
  - 三条候选路径：包名解析 → 同级目录（`~/.dsh/plugins/dsh-bnnbot`）→ `~/.dsh/plugins` 绝对路径
  - 业务包没装时明确报「未安装」，不假装成功

### 测试

新增 `maintenance-route.test.mjs`（5 条）：载入业务包、GET 不动、
POST 缺 apply 拒绝、POST 带 apply 真移动、无注册表明确报错。用例 4 文件 35 条断言。


## 0.1.1 — 2026-12-10

### 修复：深色主题下面板文字看不见

第一次上线实测：卡片是白底、文字沿用主题的浅色 ⇒ **白底浅字，整页像空的**；
「内容」「路径」两个标签页渲染成空按钮，用户以为没做。

根因：样式里写死了浅色主题的颜色（`background:'#fff'` / `'#fafafa'` / `'#f7f7f7'`），
而 DSH 是深色主题、文字颜色继承自主题。

改法：**不写死背景**，全部 `background: 'transparent'` + `color: 'inherit'`，
边框用半透明灰 `rgba(127,127,127,.32)`，代码块用 `rgba(127,127,127,.12)`。
语义色（对/错）保留，改用两种主题都能看清的绿 `#1f9d55` / 红 `#d9463f`，底色用 14% 透明。

这样浅色、深色两套主题都不会再翻车。


## 0.1.0 — 2026-12-10

首个版本。从零新建，按 DSH 官方插件规范（name/inject/apply + 独立 client 模块）。

### 新增

- 宿主端点 5 个：handshake / data/list / data/read / paths/list / paths/check
- 三道鉴权：loopback → 同源 → 令牌（令牌存 ~/.dsh/data/dsh-bnnbot-ui/state/token.txt，0600）
- 客户端面板：概览 / 内容 / 路径 三页
- 路径快照读取 + 兜底推导（业务包没装也能用）
- 测试 3 个文件 30 条断言

### 修复

- **isSameOriginPage 漏判**：浏览器标了 sec-fetch-site: cross-site 且没有 referer 时，
  旧写法（从 dsh-bnnstatus-ui 抄来的）会放行。现在只要标了不是 same-origin/none 就拒。
  该问题在原插件里同样存在，建议一并修。

### 已知限制

- 无写端点（有意为之）。
- 面板检查不替代发布门禁。
