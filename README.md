# dsh-bnnbot-ui

> Bnn 机器人的**管理面板**。装完 DSH 设置里会多一项「Bnn 机器人」。

它是 [dsh-bnnbot](https://github.com/Bnnforce/dsh-bnnbot) 的配套 UI 插件：
读业务插件的数据、调它的管理桥、改数据路径、启停任务。

## 能做什么

| 分区 | 能力 |
|---|---|
| 概览 | 数据统计、体检 8 项、最近管理操作 |
| 任务中心 | 调度器启停、单任务启停、改周期、立即执行、运行历史 |
| 用户数据 | 各数据类型的条目与文件清单 |
| 路径管理 | 路径表 + 一致性检查 + **注册表路径可编辑**（保存即生效，写前备份） |
| 插件 | 各插件启用状态 |
| 维护 | 过期文件清理（可恢复） |

## 安装

```bash
dsh plugin add dsh-bnnbot-ui
```

源码：`dsh plugin add file:/path/to/dsh-bnnbot-ui`

装完**重启 DSH**，设置里出现「Bnn 机器人」即成功。

详细见 [INSTALL.md](INSTALL.md)。

## 安全设计

- 所有端点要求令牌 + 本机回环 + 同源；写操作写审计日志。
- 改路径写的是 `_registry.json`（数据路径唯一真相源），写前自动备份。
- 不提供「改插件启用状态」：那要写 cordis patch + 重启，误点可能把机器人停掉。

## 目录

```
lib/
  index.js        插件入口（注册 8 个端点）
  routes/         auth / data / paths / tasks / plugins / registry-paths / status / maintenance
  shared/         路径快照
client/
  settings.js     面板前端（设置分区）
scripts/check.mjs
test/             6 个用例文件
```

## 卸载

```bash
dsh plugin remove dsh-bnnbot-ui
```

数据不动。

## 许可

MIT。见 [LICENSE](LICENSE)、[PRIVACY.md](PRIVACY.md)、[THIRD-PARTY.md](THIRD-PARTY.md)。
