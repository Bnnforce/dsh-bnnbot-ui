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
import { execFile } from 'node:child_process';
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

/** 正在更新的包（防并发）。 */
const UPDATING = new Set();

/** pnpm 可执行文件候选。 */
const PNPM_CANDIDATES = [
  '/data/data/com.dsharnessmobile.shell/files/usr/bin/pnpm',
  '/usr/local/bin/pnpm',
  '/usr/bin/pnpm',
];

/** 找 pnpm。 */
function pnpmPath() {
  return PNPM_CANDIDATES.find((p) => existsSync(p)) || 'pnpm';
}

/** 跑 pnpm（Promise 包装，带超时）。 */
function runPnpm(args, cwd) {
  return new Promise((resolve) => {
    execFile(pnpmPath(), args, { cwd, timeout: 180000, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
      const output = (String(stdout || '') + String(stderr || '')).slice(-2000);
      resolve(err ? { ok: false, error: String(err.message || err).slice(0, 300), output } : { ok: true, output });
    });
  });
}

/**
 * 更新一个插件到 npm 最新版。
 *
 * 只允许白名单内的包；link/file 安装的包拒绝（那是本地开发版，应从仓库更新）。
 *
 * @param {string} pkg
 * @returns {Promise<{ok:boolean, error?:string, pkg?:string, output?:string, restartRequired?:boolean}>}
 */
export async function updatePlugin(pkg, opts = {}) {
  const known = OUR_PLUGINS.some((p) => p.pkg === pkg);
  if (!known) return { ok: false, error: '不在插件白名单：' + pkg };
  if (UPDATING.has(pkg)) return { ok: false, error: '这个插件正在更新，请稍等' };
  const dir = profileDir();
  let deps = {};
  try { deps = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies || {}; } catch { deps = {}; }
  const spec = String(deps[pkg] || '');
  if (spec.startsWith('link:') || spec.startsWith('file:')) {
    return { ok: false, error: '这是本地开发安装（' + spec.slice(0, 30) + '），请从仓库更新，不要用 npm' };
  }
  UPDATING.add(pkg);
  try {
    const runner = typeof opts.run === 'function' ? opts.run : runPnpm;
    const r = await runner(['add', pkg + '@latest'], dir);
    return { ok: r.ok, error: r.error, pkg, output: r.output, restartRequired: r.ok };
  } finally {
    UPDATING.delete(pkg);
  }
}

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
    '/bnnbot/plugins/update': guardedFn(async (req, res) => {
      // POST body 自己读（这里不引 readJsonBody，保持本文件只依赖 fs/child_process）
      let body = {};
      try {
        const chunks = [];
        await new Promise((resolve) => {
          req.on('data', (c) => chunks.push(c));
          req.on('end', resolve);
          req.on('error', resolve);
        });
        if (chunks.length) body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      } catch { body = {}; }
      if (body.confirm !== true) { send(res, 400, { ok: false, error: '更新需要 confirm:true' }); return; }
      const r = await updatePlugin(String(body.pkg || ''));
      send(res, r.ok ? 200 : 400, { ok: r.ok, data: r, error: r.ok ? undefined : r.error });
    }),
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
