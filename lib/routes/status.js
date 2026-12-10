/**
 * routes/status.js — 状态中心 / 诊断 / 审计（只读）
 *
 * GET /bnnbot/status    总览
 * GET /bnnbot/diagnose  逐项诊断
 * GET /bnnbot/audit     最近管理操作
 *
 * @module dsh-bnnbot-ui/routes/status
 */

import { guarded as realGuarded, sendJson as realSendJson } from './auth.js';

const ADMIN_SYMBOL = Symbol.for('bnnbot.admin.v1');

function bridge() {
  try {
    const b = globalThis[ADMIN_SYMBOL];
    return b && b.status ? b : null;
  } catch {
    return null;
  }
}

/**
 * 状态端点。
 *
 * @param {{guarded?:Function, sendJson?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function statusRoutes(p = {}) {
  const guarded = typeof p.guarded === 'function' ? p.guarded : realGuarded;
  const send = typeof p.sendJson === 'function' ? p.sendJson : realSendJson;

  const wrap = (fn) => guarded(async (req, res) => {
    const b = bridge();
    if (!b) { send(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' }); return; }
    try {
      const r = fn(b);
      send(res, 200, { ok: true, data: r });
    } catch (e) {
      send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  });

  return {
    '/bnnbot/status': wrap((b) => b.status.overview()),
    '/bnnbot/diagnose': wrap((b) => b.status.diagnose()),
    '/bnnbot/audit': wrap((b) => (b.audit && typeof b.audit.read === 'function' ? b.audit.read(50) : [])),
  };
}
