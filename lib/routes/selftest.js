/**
 * routes/selftest.js — 运行期自测（面板「诊断 › 测试」）
 *
 * POST /bnnbot/selftest
 *
 * 会真的做一遍操作（读数据/写探测/写审计），不是只读检查。
 *
 * @module dsh-bnnbot-ui/routes/selftest
 */

import { guarded as realGuarded, sendJson as realSendJson } from './auth.js';

const ADMIN_SYMBOL = Symbol.for('bnnbot.admin.v1');

function bridge() {
  try {
    const b = globalThis[ADMIN_SYMBOL];
    return b && b.test && typeof b.test.run === 'function' ? b : null;
  } catch {
    return null;
  }
}

/**
 * 自测端点。
 *
 * @param {{guarded?:Function, sendJson?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function selftestRoutes(p = {}) {
  const guarded = typeof p.guarded === 'function' ? p.guarded : realGuarded;
  const send = typeof p.sendJson === 'function' ? p.sendJson : realSendJson;
  return {
    '/bnnbot/regression': guarded(async (req, res) => {
      const b = bridge();
      if (!b) { send(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' }); return; }
      try {
        const fn = b.test.regression;
        if (typeof fn !== 'function') { send(res, 400, { ok: false, error: '当前版本不支持全量回归' }); return; }
        send(res, 200, { ok: true, data: fn() });
      } catch (e) {
        send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }),
    '/bnnbot/selftest': guarded(async (req, res) => {
      const b = bridge();
      if (!b) { send(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' }); return; }
      try {
        send(res, 200, { ok: true, data: b.test.run() });
      } catch (e) {
        send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }),
  };
}
