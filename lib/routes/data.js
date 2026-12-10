/**
 * data.js — /bnnbot/data/* 端点
 *
 * 只读：看有哪些数据、多大、某一条的内容。
 * 写操作不在这里 —— 面板不做数据编辑（见 README「已知限制」）。
 *
 * 所有路径都从路径快照 + 注册表取，**不接受请求里传路径**。
 *
 * @module dsh-bnnbot-ui/routes/data
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { guarded, sendJson } from './auth.js';
import { readPaths } from '../shared/snapshot.js';

const SECTIONS = ['kinds', 'configs', 'states', 'logs', 'caches', 'archive'];
const SECTION_LABEL = {
  kinds: '内容', configs: '配置', states: '状态', logs: '日志', caches: '缓存', archive: '归档',
};
const DIR_SECTIONS = new Set(['kinds', 'archive']);
const MAX_WALK = 5000;
const MAX_FILES_LISTED = 200;
const MAX_TEXT = 8000;

/** 递归求和（有上限，防大目录卡死）。 */
function walkSize(dir, budget) {
  let bytes = 0;
  if (budget.left <= 0) return { bytes, truncated: true };
  try {
    for (const name of readdirSync(dir)) {
      if (budget.left <= 0) return { bytes, truncated: true };
      budget.left -= 1;
      const abs = join(dir, name);
      const st = statSync(abs);
      if (st.isDirectory()) {
        const sub = walkSize(abs, budget);
        bytes += sub.bytes;
        if (sub.truncated) return { bytes, truncated: true };
      } else {
        bytes += st.size;
      }
    }
  } catch { /* 读不到算 0 */ }
  return { bytes, truncated: false };
}

/** 读注册表；失败返回 null。 */
function loadRegistry(paths) {
  try {
    const raw = JSON.parse(readFileSync(paths.registry, 'utf8'));
    if (!raw || typeof raw !== 'object' || raw.version !== 1) return null;
    return raw;
  } catch {
    return null;
  }
}

/**
 * 列全部数据。
 *
 * @param {Record<string,string>} paths
 * @returns {object}
 */
export function listData(paths) {
  const reg = loadRegistry(paths);
  if (!reg) {
    return { ok: false, error: '注册表缺失或不可解析：' + paths.registry, root: paths.userData };
  }
  const sections = [];
  let totalEntries = 0;
  for (const section of SECTIONS) {
    const box = reg[section];
    const ids = box && typeof box === 'object' ? Object.keys(box) : [];
    totalEntries += ids.length;
    let present = 0;
    let bytes = 0;
    for (const id of ids) {
      const rel = String(box[id]?.path || '');
      if (!rel || rel.startsWith('/') || rel.includes('..')) continue;
      const abs = join(paths.userData, rel);
      if (!existsSync(abs)) continue;
      present += 1;
      try {
        const st = statSync(abs);
        if (st.isFile()) bytes += st.size;
        else bytes += walkSize(abs, { left: MAX_WALK }).bytes;
      } catch { /* 忽略单个条目 */ }
    }
    sections.push({ key: section, label: SECTION_LABEL[section] || section, declared: ids.length, present, bytes });
  }

  const kinds = [];
  const kindBox = reg.kinds && typeof reg.kinds === 'object' ? reg.kinds : {};
  for (const id of Object.keys(kindBox)) {
    const e = kindBox[id] || {};
    const rel = String(e.path || '');
    const abs = rel && !rel.includes('..') ? join(paths.userData, rel) : '';
    kinds.push({
      id,
      label: String(e.label || id),
      format: String(e.format || ''),
      scope: String(e.scope || ''),
      writer: String(e.writer || ''),
      writable: String(e.writable || ''),
      readable: e.readable === true,
      path: rel,
      present: abs ? existsSync(abs) : false,
    });
  }

  return { ok: true, root: paths.userData, totalEntries, sections, kinds };
}

/**
 * 读一条数据。
 *
 * @param {Record<string,string>} paths
 * @param {string} section
 * @param {string} id
 * @returns {object}
 */
export function readEntry(paths, section, id) {
  if (!SECTIONS.includes(section)) return { ok: false, error: '未知分类：' + section };
  const reg = loadRegistry(paths);
  if (!reg) return { ok: false, error: '注册表缺失或不可解析' };
  const box = reg[section];
  const entry = box && typeof box === 'object' ? box[id] : null;
  if (!entry) return { ok: false, error: '注册表里没有 ' + section + '.' + id };
  const rel = String(entry.path || '');
  if (!rel || rel.startsWith('/') || rel.includes('..')) return { ok: false, error: '登记的路径不合法' };
  const abs = join(paths.userData, rel);
  if (!existsSync(abs)) return { ok: true, section, id, present: false, path: rel, type: 'missing' };

  try {
    const st = statSync(abs);
    if (st.isFile()) {
      const raw = readFileSync(abs, 'utf8');
      return {
        ok: true, section, id, present: true, path: rel, type: 'file',
        bytes: st.size,
        text: raw.length > MAX_TEXT ? raw.slice(0, MAX_TEXT) : raw,
        truncated: raw.length > MAX_TEXT,
      };
    }
    const files = [];
    for (const name of readdirSync(abs)) {
      if (files.length >= MAX_FILES_LISTED) break;
      const sub = join(abs, name);
      const sst = statSync(sub);
      files.push({ name, dir: sst.isDirectory(), bytes: sst.isDirectory() ? 0 : sst.size });
    }
    return { ok: true, section, id, present: true, path: rel, type: 'dir', files, truncated: files.length >= MAX_FILES_LISTED };
  } catch (e) {
    return { ok: false, error: '读取失败：' + (e instanceof Error ? e.message : String(e)) };
  }
}

/**
 * 路由表。
 *
 * @param {{getPaths:()=>{paths:Record<string,string>}}} opts
 * @returns {Record<string, Function>}
 */
export function dataRoutes(opts) {
  const pathsOf = () => opts.getPaths().paths;

  return {
    '/bnnbot/data/list': guarded(async (req, res) => {
      sendJson(res, 200, { ok: true, data: listData(pathsOf()) });
    }),

    '/bnnbot/data/read': guarded(async (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const section = String(url.searchParams.get('section') || '');
      const id = String(url.searchParams.get('id') || '');
      if (!section || !id) return sendJson(res, 200, { ok: false, error: '需要 section 与 id' });
      sendJson(res, 200, { ok: true, data: readEntry(pathsOf(), section, id) });
    }),
  };
}
