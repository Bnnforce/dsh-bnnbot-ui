# 隐私说明

本插件**不收集、不上传任何数据**。所有内容都在你本机的 DSH 端口上展示。

## 它读什么

| 位置 | 内容 |
|---|---|
| ~/.dsh/data/dsh-bnnbot/state/paths.snapshot.json | 路径快照 |
| Bot/用户数据/_registry.json | 数据注册表 |
| Bot/用户数据/ 下登记的文件与目录 | 面板展示用的元信息与文本 |

## 令牌

首次启动生成 UUID，写入 ~/.dsh/data/dsh-bnnbot-ui/state/token.txt（权限 0600），
只在本机 HTTP 端点用，不出网。

## 删除

删 ~/.dsh/data/dsh-bnnbot-ui/ 与插件目录即可。不会动你的业务数据。
