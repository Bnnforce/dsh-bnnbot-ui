/**
 * routes/modules-admin.js — 模块管理（面板「系统 › 模块」）
 *
 * GET  /bnnbot/modules/managed   内置 + 外部模块清单（含启用状态）
 * POST /bnnbot/modules/toggle    { id, enabled }
 * POST /bnnbot/modules/rescan    重新扫描
 *
 * @module dsh-bnnbot-ui/routes/modules-admin
 */

import { guarded as realGuarded, sendJson as realSendJson, readJsonBody as realReadJsonBody } from './auth.js';

const ADMIN_SYMBOL = Symbol.for('bnnbot.admin.v1');

function bridge() {
  try {
    const b = globalThis[ADMIN_SYMBOL];
    return b && typeof b.modulesAdmin === 'function' ? b : null;
  } catch {
    return null;
  }
}

/**
 * 模块管理端点。
 *
 * @param {{guarded?:Function, sendJson?:Function, readJsonBody?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function modulesAdminRoutes(p = {}) {
  const guarded = typeof p.guarded === 'function' ? p.guarded : realGuarded;
  const send = typeof p.sendJson === 'function' ? p.sendJson : realSendJson;
  const readJsonBody = typeof p.readJsonBody === 'function' ? p.readJsonBody : realReadJsonBody;

  const wrap = (fn) => guarded(async (req, res) => {
    const b = bridge();
    if (!b) { send(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' }); return; }
    try {
      const out = await fn(b, req);
      if (out && out.ok === false) { send(res, 400, { ok: false, error: out.error || '操作失败' }); return; }
      send(res, 200, { ok: true, data: out });
    } catch (e) {
      send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  });

  return {
    '/bnnbot/modules/managed': wrap((b) => b.modulesAdmin()),
    '/bnnbot/modules/toggle': wrap(async (b, req) => {
      const body = await readJsonBody(req);
      if (!body || !body.id) return { ok: false, error: '缺 id' };
      return b.modulesToggle(String(body.id), body.enabled === true);
    }),
    '/bnnbot/modules/rescan': wrap((b) => b.modulesRescan()),
    '/bnnbot/modules/install-official': wrap((b) => b.modulesInstallOfficial()),
    '/bnnbot/modules/install-zip': wrap(async (b, req) => {
      const body = await readJsonBody(req);
      if (!body || !body.data) return { ok: false, error: '缺 zip 数据（base64）' };
      return b.modulesInstallZip(String(body.data));
    }),
    '/bnnbot/modules/uninstall': wrap(async (b, req) => {
      const body = await readJsonBody(req);
      if (!body || !body.id) return { ok: false, error: '缺 id' };
      if (body.confirm !== true) return { ok: false, error: '卸载需要 confirm:true（会移到归档）' };
      return b.modulesUninstall(String(body.id));
    }),
  };
}
