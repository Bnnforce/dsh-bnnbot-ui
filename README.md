# dsh-bnnbot-ui

> DSH 设置页里的「Bnn 机器人」面板：数据浏览、模块管理、任务、日志、自检。

## 一、五个一级入口

| 入口 | 里面有什么 |
|---|---|
| 📦 **Bot 数据** | 17 类数据平铺（可搜索），点进去是内容浏览器：查看 / 编辑 / 删除 / 恢复 |
| 🧩 **扩展模块** | 模块（内置 / 官方 / 外部）+ 插件更新。启停、铺官方、装 zip、卸载 |
| ⚙️ **Bot 配置** | 路径（注册表路径可改）+ 运行参数（只读） |
| 📊 **总状态** | 状态卡 + 概览 + 体检 |
| 🔧 **系统维护** | 任务 / 日志 / 自检 / 数据清理 / 插件 |

## 二、能做什么

### 数据

- 浏览任意数据类（群记忆、小传、群史、日记、积分、关系…）
- 搜索、分页、编辑保存（写前自动备份）
- 删除进归档，可恢复

### 模块

- 三组视图：内置（25）/ 官方（6）/ 外部（第三方）
- 一键启用/停用（重启生效）
- 铺设官方模块、安装 zip（默认停用）、卸载进归档

### 任务

- 主插件 5 个 + 外部 11 个，共 16 个
- 改周期、立即执行、启停
- 执行结果内联反馈（不弹窗）

### 诊断

- 体检：注册表 / 路径 / 写权限 / 模型 / 事件桥 / 调度器 / 任务状态 / 日志目录
- 快速自检（12 项）+ 完整回归（22 项）
- 管理操作审计

## 三、安装

```bash
dsh plugin add dsh-bnnbot-ui
```

前置：`dsh-bnnbot` 已安装并启用（面板通过它的管理桥取数据）。

打开：DSH 设置 → **Bnn 机器人**。

## 四、怎么连主插件

不走 HTTP 内部通信，走同进程 Symbol 桥：

```js
const admin = globalThis[Symbol.for('bnnbot.admin.v1')];
```

面板插件把桥包成 HTTP 端点给前端用：

```
GET  /bnnbot/status          GET  /bnnbot/paths/info
GET  /bnnbot/data/list       POST /bnnbot/content/write
GET  /bnnbot/modules         GET  /bnnbot/modules/managed
POST /bnnbot/modules/toggle  POST /bnnbot/modules/install-zip
GET  /bnnbot/tasks           GET  /bnnbot/logs/list
POST /bnnbot/selftest        POST /bnnbot/regression
```

桥不在时（主插件未启用）端点返回 503，前端显示「业务插件未启用」。

## 五、前端结构

单文件客户端：`client/settings.js`（无需构建，DSH 直接加载）。

```js
window.__ModuleLoader__.load({
  id: 'dsh-bnnbot-ui',
  factory(require) {
    const React = require('react');
    const { useState, useEffect, useCallback, useRef } = React;  // ⚠️ 少一个就整页空白
    ...
  },
});
```

### 设计要点

- **五个一级入口**，数据类不再分散在多个分类
- **逐项容错**：任一数据端点失败只影响对应区块，不整页空白
- **滚动位置记忆**：进子页再返回不跳顶
- **popstate 接管**：物理返回键逐级回退
- **错误边界**：单页出错不影响其他页

## 六、目录

```
lib/
  index.js        插件入口（注册 settings.section）
  routes/         13 个路由文件（auth/data/paths/tasks/...）
  shared/         快照等公共逻辑
client/
  settings.js     单文件前端（约 1700 行）
scripts/
  check-client-hooks.mjs   hook 解构校验（防整页空白）
```

## 七、安全设计

- 所有端点要 token（`auth.js` 生成，握手后注入前端）
- 写操作记审计（`admin-audit.jsonl`）
- 删除是「移到归档」，不是真删
- 面板不直接读写文件，全部经主插件的数据层（权限与锁都在那边）

## 八、卸载

```bash
dsh plugin remove dsh-bnnbot-ui
```

不影响数据与主插件。

## 九、验收

```bash
node test/run.mjs                  # 6 个用例
node scripts/check-client-hooks.mjs # hook 解构
```

## 许可

MIT
