/**
 * maintenance.js — /bnnbot/data/maintenance（面板维护面）
 *
 * 面板自己不实现清理逻辑 —— 那会与业务包漂移。
 * 这里**动态调用业务包**（dsh-bnnbot）的 data/maintenance.js；
 * 业务包没装时明确告诉面板「未安装」，而不是假装成功。
 *
 * GET  查（dry-run）
 * POST 执行（body: {"apply":true}）
 *
 * @module dsh-bnnbot-ui/routes/maintenance
 */

import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { guarded, sendJson, readJsonBody } from './auth.js';

/**
 * 找业务包的三条路（按顺序试）：
 *   ① 包名解析（profile 的 node_modules 里有软链时）
 *   ② 与本包**同级**目录（~/.dsh/plugins/dsh-bnnbot）—— 手工装插件时的常态
 *   ③ ~/.dsh/plugins 下的绝对路径
 * 三条都不通才认为「未安装」。
 */
function candidateSpecs() {
  const home = String(process.env.DSH_HOME ?? '').trim() || join(homedir(), '.dsh');
  return [
    'dsh-bnnbot/lib/data/maintenance.js',
    // lib/routes/ → lib/ → 包根 → plugins/dsh-bnnbot（三级）
    new URL('../../../dsh-bnnbot/lib/data/maintenance.js', import.meta.url).href,
    pathToFileURL(join(home, 'plugins', 'dsh-bnnbot', 'lib', 'data', 'maintenance.js')).href,
  ];
}

/**
 * 载入业务包的维护模块（失败返回 null）。
 *
 * @returns {Promise<{scan:Function, cleanup:Function}|null>}
 */
export async function loadBusinessMaintenance() {
  for (const spec of candidateSpecs()) {
    try {
      const mod = await import(spec);
      if (typeof mod.scan === 'function' && typeof mod.cleanup === 'function') return mod;
    } catch { /* 试下一条 */ }
  }
  return null;
}

/**
 * 路由表。
 *
 * @param {{getPaths:()=>({paths:Record<string,string>}), getRegistry:()=>object|null}} opts
 * @returns {Record<string, Function>}
 */
export function maintenanceRoutes(opts) {
  const depsOf = () => {
    const snap = opts.getPaths();
    const registry = typeof opts.getRegistry === 'function' ? opts.getRegistry() : null;
    return registry ? { paths: snap.paths, registry } : null;
  };

  return {
    '/bnnbot/data/maintenance': guarded(async (req, res) => {
      const mod = await loadBusinessMaintenance();
      if (!mod) return sendJson(res, 200, { ok: false, error: '业务包 dsh-bnnbot 未安装，维护功能不可用' });

      const deps = depsOf();
      if (!deps) return sendJson(res, 200, { ok: false, error: '读不到注册表' });

      const method = String(req.method || 'GET').toUpperCase();
      if (method === 'GET') {
        const p = mod.scan(deps);
        return sendJson(res, 200, {
          ok: true,
          data: {
            ok: true,
            scanned: p.scanned,
            totalBytes: p.totalBytes,
            expiredFiles: p.expiredFiles,
            expiredBytes: p.expiredBytes,
            items: p.items.filter((r) => r.expired > 0),
          },
        });
      }

      if (method !== 'POST') return sendJson(res, 200, { ok: false, error: '只支持 GET / POST' });
      const body = await readJsonBody(req);
      if (body.apply !== true) return sendJson(res, 200, { ok: false, error: '需要 {"apply":true} 才执行' });
      const r = mod.cleanup(deps, { apply: true });
      return sendJson(res, 200, {
        ok: r.ok,
        data: {
          moved: r.moved,
          movedBytes: r.movedBytes,
          trashDir: r.trashDir,
          items: r.items,
        },
        ...(r.errors && r.errors.length ? { error: r.errors.slice(0, 3).join('; ') } : {}),
      });
    }),
  };
}
