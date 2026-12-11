/**
 * routes/plugins.js — 我们自己的插件：装没装、什么版本、有没有新版
 *
 * 只列 Bnn 机器人生态要用的插件（不列 DSH 自带工具链）。
 *
 * GET /bnnbot/plugins           读本地 + npm 最新版（缓存 10 分钟）
 * GET /bnnbot/plugins?refresh=1 强制重查 npm
 *
 * @module dsh-bnnbot-ui/routes/plugins
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { guarded, sendJson } from './auth.js';

/** 我们的插件（顺序 = 依赖顺序）。 */
const OUR_PLUGINS = [
  { pkg: '@zaofan/dsh-qqbot', label: 'QQ 上游', hint: '收发消息、卡片' },
  { pkg: 'dsh-bnnbot', label: 'Bnn 主插件', hint: '数据层/工具/任务' },
  { pkg: 'dsh-bnnbot-ui', label: '面板', hint: '就是当前这个管理台' },
  { pkg: 'bnn-custom', label: 'QQ 扩展包', hint: '命令/卡片，自动铺到 qqbot' },
  { pkg: 'dsh-plugin-bilibili', label: '哔哩哔哩', hint: 'B 站查询/逛逛' },
];

/** npm 查询缓存（包名 → {at, latest}）。 */
const cache = new Map();
const CACHE_MS = 10 * 60 * 1000;

/** profile 目录。 */
function profileDir() {
  const home = String(process.env.DSH_HOME || '').trim() || join(homedir(), '.dsh');
  const name = String(process.env.DSH_PROFILE || 'web').trim() || 'web';
  return join(home, 'profiles', name);
}

/**
 * 包名 → cordis id（历史兼容：删掉 dsh- 前缀，作用域取最后段）。
 *
 * @param {string} pkg
 * @returns {string}
 */
export function idOfPackage(pkg) {
  const bare = String(pkg || '').split('/').pop() || '';
  return bare.replace(/^dsh-/, '');
}

/** 读本地安装信息。 */
function localOf(dir, pkg) {
  const pkgFile = join(dir, 'node_modules', pkg, 'package.json');
  try {
    const j = JSON.parse(readFileSync(pkgFile, 'utf8'));
    return { installed: true, version: String(j.version || ''), name: String(j.name || '') };
  } catch {
    return { installed: false, version: '', name: '' };
  }
}

/** 查 npm 最新版（失败返回空，不报错）。 */
async function latestOf(pkg, refresh) {
  const hit = cache.get(pkg);
  if (!refresh && hit && Date.now() - hit.at < CACHE_MS) return hit.latest;
  try {
    const res = await fetch('https://registry.npmjs.org/' + encodeURIComponent(pkg) + '/latest', {
      headers: { 'User-Agent': 'dsh-bnnbot-ui' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) { cache.set(pkg, { at: Date.now(), latest: '' }); return ''; }
    const j = await res.json();
    const latest = String(j.version || '');
    cache.set(pkg, { at: Date.now(), latest });
    return latest;
  } catch {
    cache.set(pkg, { at: Date.now(), latest: '' });
    return '';
  }
}

/** 版本比较：返回 true 表示本地落后。 */
export function isOutdated(installed, latest) {
  if (!installed || !latest) return false;
  const a = installed.split('-');
  const b = latest.split('-');
  const pa = String(a[0]).split('.').map(Number);
  const pb = String(b[0]).split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) < (pb[i] || 0)) return true;
    if ((pa[i] || 0) > (pb[i] || 0)) return false;
  }
  return false;
}

/**
 * 插件状态。
 *
 * @param {boolean} [refresh]
 * @returns {Promise<{profile:string, items:Array<object>}>}
 */
export async function listPlugins(refresh, opts = {}) {
  const dir = profileDir();
  const fetchLatest = typeof opts.fetchLatest === 'function' ? opts.fetchLatest : latestOf;
  let deps = {};
  try { deps = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies || {}; } catch { deps = {}; }

  const items = [];
  for (const p of OUR_PLUGINS) {
    const local = localOf(dir, p.pkg);
    const declared = Object.hasOwn(deps, p.pkg);
    const latest = await fetchLatest(p.pkg, refresh === true);
    items.push({
      pkg: p.pkg,
      label: p.label,
      hint: p.hint,
      declared,
      installed: local.installed || declared,
      version: local.version,
      latest,
      outdated: isOutdated(local.version, latest),
      state: !local.installed && !declared ? 'missing' : (isOutdated(local.version, latest) ? 'outdated' : 'ok'),
    });
  }
  return { profile: dir, items };
}

/**
 * 注册插件端点。
 *
 * @param {{guarded?:Function, sendJson?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function pluginsRoutes(p = {}) {
  const guardedFn = typeof p.guarded === 'function' ? p.guarded : guarded;
  const send = typeof p.sendJson === 'function' ? p.sendJson : sendJson;
  return {
    '/bnnbot/plugins': guardedFn(async (req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const refresh = url.searchParams.get('refresh') === '1';
      try {
        send(res, 200, { ok: true, data: await listPlugins(refresh) });
      } catch (e) {
        send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }),
  };
}
