# 安装教程

## 前提

- 已装 DeepSeek Harness
- 已装主插件 `dsh-bnnbot`（面板的数据来自它）

## 安装

```bash
dsh plugin add dsh-bnnbot-ui
```

源码安装：

```bash
dsh plugin add file:/绝对路径/dsh-bnnbot-ui
```

## 重启

**必须重启 DSH**（设置项在启动时注册）。

## 验证

1. 打开 设置 → 应该看到 **「Bnn 机器人」**
2. 点进去 → 概览 → 体检应显示「全部通过」（模型一项只有 DSH 运行时可通）
3. 任务中心 → 应看到 5 个任务，调度器「运行中」
4. 路径管理 → 滚到底「注册表路径（可调）」→ 随便改一条路径保存，应提示备份路径

## 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| 设置里没有「Bnn 机器人」 | 客户端 bundle 没加载 | 重启 DSH；查日志 `[bnnbot-ui]` |
| 打开报 HTTP 404 | 端点没注册（旧版 bug） | 升级到 0.4.0+ 并重启 |
| 所有页面空白 | 主插件没启用 | 先装 dsh-bnnbot 并重启 |
| 任务页 503 | 主插件没加载（管理桥不在） | 启用 dsh-bnnbot |
| 改路径保存失败 | 路径非法（绝对路径/含 ..） | 用相对数据根的路径 |

## 卸载

```bash
dsh plugin remove dsh-bnnbot-ui
```


## 本地自检（开发者）

```bash
node scripts/dev-setup.mjs
cd ~/.dsh/repos-dev/dsh-bnnbot-ui
node scripts/check.mjs
```
