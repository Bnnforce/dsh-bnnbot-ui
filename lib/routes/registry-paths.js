/**
 * routes/registry-paths.js — 注册表路径管理（可写）
 *
 * GET  /bnnbot/paths/registry  列出可调路径（含是否存在/条目数）
 * POST /bnnbot/paths/registry  改某条路径 {section,id,path}
 *
 * ⚠️ 写的是 `_registry.json`（数据路径唯一真相源），改完**立即生效**，不用重启；
 *    写前插件侧会自动备份到 archive/bak/registry/。
 *
 * 所有写操作记审计。
 *
 * @module dsh-bnnbot-ui/routes/registry-paths
 */

import { guarded as realGuarded, sendJson as realSendJson, readJsonBody as realReadJsonBody } from './auth.js';

/** 管理桥符号。 */
const ADMIN_SYMBOL = Symbol.for('bnnbot.admin.v1');

/** 取桥（要求 paths 能力齐全）。 */
function bridge() {
  try {
    const b = globalThis[ADMIN_SYMBOL];
    return b && b.paths && typeof b.paths.list === 'function' ? b : null;
  } catch {
    return null;
  }
}

/**
 * 注册表路径端点。
 *
 * @param {{guarded?:Function, sendJson?:Function, readJsonBody?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function registryPathsRoutes(p = {}) {
  const guarded = typeof p.guarded === 'function' ? p.guarded : realGuarded;
  const send = typeof p.sendJson === 'function' ? p.sendJson : realSendJson;
  const readJsonBody = typeof p.readJsonBody === 'function' ? p.readJsonBody : realReadJsonBody;

  const audit = (b, action, args, ok, detail) => {
    try { b.audit?.write?.({ action, by: 'panel', args, ok, detail }); } catch { /* ignore */ }
  };

  return {
    '/bnnbot/paths/registry/check': guarded(async (req, res) => {
      const b = bridge();
      if (!b) { send(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' }); return; }
      try {
        send(res, 200, { ok: true, data: b.paths.check() });
      } catch (e) {
        send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }),
    '/bnnbot/paths/registry': guarded(async (req, res) => {
      const b = bridge();
      if (!b) { send(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' }); return; }
      const method = String(req.method || 'GET').toUpperCase();

      if (method === 'GET') {
        try {
          send(res, 200, { ok: true, data: b.paths.list() });
        } catch (e) {
          send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }
      if (method !== 'POST') { send(res, 405, { ok: false, error: '只支持 GET / POST' }); return; }

      let body = {};
      try { body = await readJsonBody(req); } catch { send(res, 400, { ok: false, error: '请求体不是合法 JSON' }); return; }
      const section = String(body.section || '');
      const id = String(body.id || '');
      const path = String(body.path || '');
      if (!section || !id) { send(res, 400, { ok: false, error: '缺 section / id' }); return; }

      let r;
      try {
        r = b.paths.set({ section, id, path });
      } catch (e) {
        r = { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
      audit(b, 'setPath', { section, id, path }, r.ok === true, r.error || r.item?.path || '');
      if (!r.ok) { send(res, 400, { ok: false, error: r.error }); return; }
      send(res, 200, { ok: true, data: { item: r.item, backup: r.backup } });
    }),
  };
}
