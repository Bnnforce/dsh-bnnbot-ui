/**
 * routes/modules.js — 能力模块清单（面板动态分类）
 *
 * GET /bnnbot/modules
 *
 * 面板按它渲染一级分类与数据集；业务插件不在时 503。
 *
 * @module dsh-bnnbot-ui/routes/modules
 */

import { guarded as realGuarded, sendJson as realSendJson } from './auth.js';

const ADMIN_SYMBOL = Symbol.for('bnnbot.admin.v1');

function bridge() {
  try {
    const b = globalThis[ADMIN_SYMBOL];
    return b && typeof b.modules === 'function' ? b : null;
  } catch {
    return null;
  }
}

/**
 * 模块端点。
 *
 * @param {{guarded?:Function, sendJson?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function modulesRoutes(p = {}) {
  const guarded = typeof p.guarded === 'function' ? p.guarded : realGuarded;
  const send = typeof p.sendJson === 'function' ? p.sendJson : realSendJson;
  return {
    '/bnnbot/modules': guarded(async (req, res) => {
      const b = bridge();
      if (!b) { send(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' }); return; }
      try {
        send(res, 200, { ok: true, data: b.modules() });
      } catch (e) {
        send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }),
  };
}
