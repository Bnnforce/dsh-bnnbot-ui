/**
 * paths.js — /bnnbot/paths/* 端点
 *
 * 只读：看清路径表，并做一个「面板级」一致性快照。
 *
 * ⚠️ 这不替代 `Bot/scripts/check-paths.mjs`（那是发布门禁，已并入 preflight）。
 * 这里只查三件事：注册表能不能解析、登记的路径在不在、content 下有没有孤儿目录。
 * 枚举字段、counts 自洽等严格校验仍归门禁。
 *
 * @module dsh-bnnbot-ui/routes/paths
 */

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { guarded, sendJson } from './auth.js';
import { readPaths } from '../shared/snapshot.js';

const PATH_LABELS = [
  ['workspace', '工作区根'],
  ['bot', 'Bot'],
  ['userData', '用户数据'],
  ['registry', '数据注册表'],
  ['content', '内容'],
  ['config', '配置'],
  ['state', '状态'],
  ['logs', '日志'],
  ['cache', '缓存'],
  ['archive', '归档'],
  ['dataRoot', '上游数据根'],
  ['extData', '扩展共享数据'],
  ['qqbotData', '上游私有数据'],
  ['dshHome', 'DSH 主目录'],
];

/**
 * 路径表（含是否可写）。
 *
 * @param {{paths:Record<string,string>, source:string, reason?:string}} snap
 * @returns {object}
 */
export function listPaths(snap) {
  const readonly = new Set(['workspace', 'bot', 'dshHome', 'extData', 'qqbotData', 'registry']);
  const rows = PATH_LABELS.map(([key, label]) => ({
    key,
    label,
    value: String(snap.paths[key] || ''),
    exists: snap.paths[key] ? existsSync(snap.paths[key]) : false,
    readonly: readonly.has(key),
  }));
  return { ok: true, source: snap.source, generatedAt: snap.generatedAt || '', reason: snap.reason || '', rows };
}

/**
 * 面板级一致性检查（三件事，不替代门禁）。
 *
 * @param {Record<string,string>} paths
 * @returns {object}
 */
export function quickCheck(paths) {
  const errors = [];
  const warns = [];

  let reg = null;
  try {
    reg = JSON.parse(readFileSync(paths.registry, 'utf8'));
  } catch (e) {
    errors.push('注册表读不出来：' + (e instanceof Error ? e.message : String(e)));
  }

  let registered = 0;
  let present = 0;
  if (reg && typeof reg === 'object') {
    for (const section of ['kinds', 'configs', 'states', 'logs', 'caches']) {
      const box = reg[section];
      if (!box || typeof box !== 'object') continue;
      for (const id of Object.keys(box)) {
        registered += 1;
        const rel = String(box[id]?.path || '');
        if (!rel || rel.startsWith('/') || rel.includes('..')) {
          errors.push(section + '.' + id + ' 登记的路径不合法');
          continue;
        }
        if (existsSync(join(paths.userData, rel))) present += 1;
        else warns.push(section + '.' + id + ' 尚未落盘（' + rel + '）');
      }
    }
  }

  // content 下的孤儿目录
  const content = paths.content;
  if (reg && existsSync(content)) {
    const reg2 = reg.kinds && typeof reg.kinds === 'object' ? reg.kinds : {};
    const declared = new Set(Object.values(reg2).map((e) => String(e?.path || '')).filter(Boolean));
    try {
      for (const name of readdirSync(content, { withFileTypes: true })) {
        const rel = 'content/' + name.name;
        if (name.isFile()) { errors.push('content 根下不该放文件：' + rel); continue; }
        const covered = [...declared].some((p) => p === rel || p.startsWith(rel + '/'));
        if (!covered) errors.push('孤儿目录（注册表未登记）：' + rel);
      }
    } catch { /* 读不到就跳过 */ }
  }

  if (registered === 0) errors.push('注册表里 0 条数据 —— 判异常');

  return { ok: errors.length === 0, registered, present, errors, warns };
}

/**
 * 路由表。
 *
 * @param {{getPaths:()=>({paths:Record<string,string>,source:string,reason?:string,generatedAt?:string})}} opts
 * @returns {Record<string, Function>}
 */
export function pathsRoutes(opts) {
  return {
    '/bnnbot/paths/list': guarded(async (req, res) => {
      sendJson(res, 200, { ok: true, data: listPaths(opts.getPaths()) });
    }),

    '/bnnbot/paths/info': guarded(async (req, res) => {
      // 业务插件同进程 → 优先问它的管理桥（拿到真实 readPrefer / 数据根）
      try {
        const b = globalThis[Symbol.for('bnnbot.admin.v1')];
        if (b && b.paths && typeof b.paths.info === 'function') {
          sendJson(res, 200, { ok: true, info: b.paths.info(), source: 'plugin' });
          return;
        }
      } catch { /* 桥坏了走兜底 */ }
      sendJson(res, 200, { ok: true, info: null, source: 'none', error: '业务插件未启用' });
    }),
    '/bnnbot/paths/check': guarded(async (req, res) => {
      sendJson(res, 200, { ok: true, data: quickCheck(opts.getPaths().paths) });
    }),
  };
}
