# 功能与端点清单

## 端点（全部需要令牌 + 本机 + 同源）

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/bnnbot/handshake` | 拿面板令牌 |
| GET | `/bnnbot/data/list` | 数据总览（各分区条目/体积） |
| GET | `/bnnbot/paths/list` | 路径快照表 |
| GET | `/bnnbot/paths/info` | 数据根/workspace/读偏好 |
| GET | `/bnnbot/paths/check` | 路径一致性 |
| GET | `/bnnbot/paths/registry` | 注册表可调路径清单 |
| POST | `/bnnbot/paths/registry` | 改注册表路径（写前备份） |
| GET | `/bnnbot/paths/registry/check` | 注册表路径体检 |
| GET | `/bnnbot/tasks` | 任务列表 + 调度器状态 |
| POST | `/bnnbot/tasks` | run / configure / start / stop / history |
| GET | `/bnnbot/plugins` | 插件启用状态（只读） |
| GET | `/bnnbot/status` | 状态总览 |
| GET | `/bnnbot/diagnose` | 8 项诊断 |
| GET | `/bnnbot/audit` | 最近管理操作 |
| GET/POST | `/bnnbot/data/maintenance` | 过期清理（dry-run / apply） |

## 前端分区

概览 / 任务中心 / 用户数据 / 路径管理 / 插件 / 维护。

## 门禁

- 令牌：`~/.dsh/.bnnbot-token`（自动生成，注入 index.html）
- 来源：`sec-fetch-site: same-origin`
- 网络：仅 127.0.0.1 / ::1
- 写操作：全部记审计


## 三级界面与内容端点（0.6.0）

一级：记忆 / 群史 / 人物 / 积分与玩法 / 系统；二级：数据集；三级：条目（查看/编辑/删除）。

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/bnnbot/content/list?kind=` | 列某数据集条目 |
| GET | `/bnnbot/content/read?kind=&key=` | 读一条 |
| POST | `/bnnbot/content/write` | 改一条（写前备份） |
| POST | `/bnnbot/content/remove` | 软删（需 confirm:true） |
| POST | `/bnnbot/content/restore` | 从归档恢复 |
| GET | `/bnnbot/logs/list` `/bnnbot/logs/read` | 日志查看 |
| POST | `/bnnbot/selftest` | 运行期自测 |

写操作全部记审计（`logs/admin-audit.jsonl`）。


## 模块管理（0.13.0）

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/bnnbot/modules/managed` | 内置 + 外部模块清单 |
| POST | `/bnnbot/modules/toggle` | 启用/停用（需重启） |
| POST | `/bnnbot/modules/install-official` | 铺设官方模块 |
| POST | `/bnnbot/modules/install-zip` | 安装 zip（默认停用） |
| POST | `/bnnbot/modules/uninstall` | 卸载（进归档） |
| POST | `/bnnbot/modules/rescan` | 重新扫描 |
