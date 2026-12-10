/**
 * routes/plugins.js — 插件启用状态（只读）
 *
 * 数据来源：profile 的 package.json dependencies + cordis.patch.yml 的 disabled 覆盖。
 *
 * ⚠️ 只读：改启用状态要写 patch + 重启，本端点不改文件（避免面板误操作把机器人点没）。
 *
 * GET /bnnbot/plugins
 *
 * @module dsh-bnnbot-ui/routes/plugins
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { guarded, sendJson } from './auth.js';

/** profile 目录。 */
function profileDir() {
  const home = String(process.env.DSH_HOME || '').trim() || join(homedir(), '.dsh');
  const name = String(process.env.DSH_PROFILE || 'web').trim() || 'web';
  return join(home, 'profiles', name);
}

/** 包名 → cordis id（约定：去掉 dsh- 前缀；@scope/name 取 name）。 */
export function idOfPackage(pkg) {
  const bare = String(pkg || '').split('/').pop() || '';
  return bare.replace(/^dsh-/, '');
}

/**
 * 从 patch 文本里看某个 id 的状态。
 *
 * 三种情况要分开（混在一起会把「声明了但没关」误判成「没声明」）：
 *   · 块不存在        → { declared:false, disabled:null }
 *   · 块存在但没写     → { declared:true,  disabled:null }
 *   · 块存在且写了     → { declared:true,  disabled:bool }
 *
 * @param {string} text
 * @param {string} id
 * @returns {{declared:boolean, disabled:boolean|null}}
 */
export function patchStateOf(text, id) {
  const lines = String(text || '').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^\s*-\s*id:\s*(\S+)\s*$/.exec(lines[i]);
    if (!m || m[1] !== id) continue;
    for (let j = i + 1; j < Math.min(lines.length, i + 4); j += 1) {
      if (/^\s*-\s*id:/.test(lines[j])) break;
      const d = /^\s*disabled:\s*(true|false)/.exec(lines[j]);
      if (d) return { declared: true, disabled: d[1] === 'true' };
    }
    return { declared: true, disabled: null };
  }
  return { declared: false, disabled: null };
}

/**
 * 列出插件与启用状态。
 *
 * @returns {{ok:boolean, data?:{profile:string, items:Array<object>}, error?:string}}
 */
export function listPlugins() {
  const dir = profileDir();
  try {
    const pkgFile = join(dir, 'package.json');
    if (!existsSync(pkgFile)) return { ok: false, error: '找不到 profile/package.json：' + pkgFile };
    const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
    const deps = Object.keys(pkg.dependencies || {});
    const patchFile = join(dir, 'cordis.patch.yml');
    const patch = existsSync(patchFile) ? readFileSync(patchFile, 'utf8') : '';

    const items = deps
      .filter((d) => !/^@napi-rs\//.test(d) && !/^@deepseek-ai\//.test(d))
      .map((d) => {
        const id = idOfPackage(d);
        const st = patchStateOf(patch, id);
        return {
          pkg: d,
          id,
          enabled: st.disabled !== true,
          declared: st.declared,
          note: !st.declared
            ? '未在 patch 里声明（走默认启用）'
            : (st.disabled === null ? 'patch 里声明了，未写 disabled（默认启用）' : (st.disabled ? 'patch 里停用' : 'patch 里启用')),
        };
      });
    return { ok: true, data: { profile: dir, items } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * 注册插件端点。
 *
 * @param {{getPaths?:Function, sendJson?:Function, guarded?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function pluginsRoutes(p = {}) {
  const guardedFn = typeof p.guarded === 'function' ? p.guarded : guarded;
  const send = typeof p.sendJson === 'function' ? p.sendJson : sendJson;
  return {
    '/bnnbot/plugins': guardedFn(async (req, res) => {
      const r = listPlugins();
      if (!r.ok) { send(res, 500, { ok: false, error: r.error }); return; }
      send(res, 200, { ok: true, data: r.data });
    }),
  };
}
