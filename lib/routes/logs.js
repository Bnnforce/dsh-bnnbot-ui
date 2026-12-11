/**
 * routes/logs.js — 日志查看（面板「诊断 › 日志」）
 *
 * GET /bnnbot/logs/list
 * GET /bnnbot/logs/read?name=&lines=
 *
 * @module dsh-bnnbot-ui/routes/logs
 */

import { guarded as realGuarded, sendJson as realSendJson } from './auth.js';

const ADMIN_SYMBOL = Symbol.for('bnnbot.admin.v1');

function bridge() {
  try {
    const b = globalThis[ADMIN_SYMBOL];
    return b && b.logs && typeof b.logs.list === 'function' ? b : null;
  } catch {
    return null;
  }
}

/**
 * 日志端点。
 *
 * @param {{guarded?:Function, sendJson?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function logsRoutes(p = {}) {
  const guarded = typeof p.guarded === 'function' ? p.guarded : realGuarded;
  const send = typeof p.sendJson === 'function' ? p.sendJson : realSendJson;

  const wrap = (fn) => guarded(async (req, res) => {
    const b = bridge();
    if (!b) { send(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' }); return; }
    try {
      const out = fn(b, req);
      if (out && out.ok === false) { send(res, 400, { ok: false, error: out.error || '读取失败' }); return; }
      send(res, 200, { ok: true, data: out });
    } catch (e) {
      send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  });

  return {
    '/bnnbot/logs/list': wrap((b) => b.logs.list()),
    '/bnnbot/logs/read': wrap((b, req) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      return b.logs.read(url.searchParams.get('name') || '', Number(url.searchParams.get('lines')) || 200);
    }),
  };
}
