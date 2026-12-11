/**
 * routes/content.js — 记忆数据的查看/编辑/删除（面板三级页的第三级）
 *
 * GET  /bnnbot/content/list?kind=
 * GET  /bnnbot/content/read?kind=&key=
 * POST /bnnbot/content/write    {kind, key, text}
 * POST /bnnbot/content/remove   {kind, key, confirm:true}
 * POST /bnnbot/content/restore  {kind, key}
 *
 * 业务逻辑全在 dsh-bnnbot 的 content 能力里（写前备份/权限/格式校验），
 * 面板只做参数与闸门。
 *
 * @module dsh-bnnbot-ui/routes/content
 */

import { guarded as realGuarded, sendJson as realSendJson, readJsonBody as realReadJsonBody } from './auth.js';

const ADMIN_SYMBOL = Symbol.for('bnnbot.admin.v1');

function bridge() {
  try {
    const b = globalThis[ADMIN_SYMBOL];
    return b && b.content && typeof b.content.list === 'function' ? b : null;
  } catch {
    return null;
  }
}

/**
 * 内容端点。
 *
 * @param {{guarded?:Function, sendJson?:Function, readJsonBody?:Function}} [p]
 * @returns {Record<string, Function>}
 */
export function contentRoutes(p = {}) {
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
    '/bnnbot/content/list': wrap((b, req) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      return b.content.list(url.searchParams.get('kind') || '');
    }),
    '/bnnbot/content/read': wrap((b, req) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      return b.content.read(url.searchParams.get('kind') || '', url.searchParams.get('key') || '');
    }),
    '/bnnbot/content/write': wrap(async (b, req) => {
      const body = await readJsonBody(req);
      if (!body || !body.kind || !body.key) return { ok: false, error: '缺 kind / key' };
      return b.content.write({ kind: String(body.kind), key: String(body.key), text: String(body.text ?? ''), by: 'panel' });
    }),
    '/bnnbot/content/remove': wrap(async (b, req) => {
      const body = await readJsonBody(req);
      if (!body || !body.kind || !body.key) return { ok: false, error: '缺 kind / key' };
      if (body.confirm !== true) return { ok: false, error: '删除需要 confirm:true（会移到归档，可恢复）' };
      return b.content.remove({ kind: String(body.kind), key: String(body.key), by: 'panel' });
    }),
    '/bnnbot/content/restore': wrap(async (b, req) => {
      const body = await readJsonBody(req);
      if (!body || !body.kind || !body.key) return { ok: false, error: '缺 kind / key' };
      return b.content.restore({ kind: String(body.kind), key: String(body.key), by: 'panel' });
    }),
  };
}
