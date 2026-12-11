/**
 * routes/tasks.js — 任务中心端点（读业务插件的管理桥）
 *
 * 为什么走 globalThis 桥：面板插件与业务插件同进程但不同包，跨包 import 会断。
 *
 *   GET  /bnnbot/tasks        任务列表
 *   POST /bnnbot/tasks        {action:'run'|'configure', id, enabled?, every_ms?}
 *
 * 桥不在（业务插件没装/没启用）→ 503 + 明确说明，不静默成功。
 *
 * @module dsh-bnnbot-ui/routes/tasks
 */

import { guarded as realGuarded, sendJson as realSendJson, readJsonBody as realReadJsonBody } from './auth.js';

/** 写审计（失败不影响主流程）。 */
function audit(bridge, action, args, ok, detail) {
  try {
    if (bridge && bridge.audit && typeof bridge.audit.write === 'function') {
      bridge.audit.write({ action, by: 'panel', args, ok, detail });
    }
  } catch { /* ignore */ }
}

/** 管理桥符号（与 dsh-bnnbot 保持一致）。 */
export const ADMIN_SYMBOL = Symbol.for('bnnbot.admin.v1');

/**
 * 取桥。
 *
 * @returns {object|null}
 */
export function adminBridge() {
  try {
    const b = globalThis[ADMIN_SYMBOL];
    return b && b.tasks && typeof b.tasks.list === 'function' ? b : null;
  } catch {
    return null;
  }
}

/**
 * 注册任务端点。
 *
 * @param {{guarded?:Function, readJsonBody?:Function, sendJson?:Function, logger?:object}} [p]
 *   —— 允许注入只为测试；生产不传，用 auth.js 的唯一实现。
 * @returns {Record<string, Function>}
 */
export function tasksRoutes(p = {}) {
  const guarded = typeof p.guarded === 'function' ? p.guarded : realGuarded;
  const readJsonBody = typeof p.readJsonBody === 'function' ? p.readJsonBody : realReadJsonBody;
  const sendJson = typeof p.sendJson === 'function' ? p.sendJson : realSendJson;

  return {
    '/bnnbot/tasks': guarded(async (req, res) => {
      const bridge = adminBridge();
      if (!bridge) {
        sendJson(res, 503, { ok: false, error: '业务插件 dsh-bnnbot 未启用（管理桥不在）' });
        return;
      }
      const method = String(req.method || 'GET').toUpperCase();
      if (method === 'GET') {
        const external = typeof bridge.tasks.external === 'function' ? bridge.tasks.external() : [];
        sendJson(res, 200, { ok: true, data: { tasks: bridge.tasks.list(), started: bridge.tasks.isStarted ? bridge.tasks.isStarted() : null, external } });
        return;
      }
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: '只支持 GET / POST' });
        return;
      }
      let body = {};
      try {
        body = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { ok: false, error: '请求体不是合法 JSON' });
        return;
      }
      const action = String(body.action || '');
      const id = String(body.id || '');
      // id 只在需要它的分支里校验（start/stop 不需要）
      if (action === 'run') {
        if (!id) { sendJson(res, 400, { ok: false, error: '缺少 id' }); return; }
        const r = await bridge.tasks.run(id);
        audit(bridge, 'run', { id }, r.ok === true, r.detail || r.error || '');
        sendJson(res, r.ok ? 200 : 400, { ok: r.ok === true, data: { result: r }, error: r.ok ? undefined : (r.error || '执行失败') });
        return;
      }
      if (action === 'start' || action === 'stop') {
        const fn = action === 'start' ? bridge.tasks.start : bridge.tasks.stop;
        if (typeof fn !== 'function') { sendJson(res, 400, { ok: false, error: '当前版本不支持 ' + action }); return; }
        const r = fn();
        audit(bridge, action, { id: '' }, r && r.ok !== false, '');
        sendJson(res, 200, { ok: true, data: { result: r } });
        return;
      }
      if (action === 'external-toggle') {
        if (!id) { sendJson(res, 400, { ok: false, error: '缺少 id' }); return; }
        const fn = bridge.tasks.externalToggle;
        if (typeof fn !== 'function') { sendJson(res, 400, { ok: false, error: '当前版本不支持扩展包任务启停' }); return; }
        const enabled = body.enabled !== false;
        const r = fn(id, enabled);
        audit(bridge, 'external-toggle', { id, enabled }, r.ok === true, r.error || '');
        sendJson(res, r.ok ? 200 : 400, { ok: r.ok === true, data: { result: r }, error: r.ok ? undefined : r.error });
        return;
      }
      if (action === 'history') {
        if (!id) { sendJson(res, 400, { ok: false, error: '缺少 id' }); return; }
        const list = typeof bridge.tasks.history === 'function' ? bridge.tasks.history(id) : [];
        sendJson(res, 200, { ok: true, data: { history: list } });
        return;
      }
      if (action === 'configure') {
        if (!id) { sendJson(res, 400, { ok: false, error: '缺少 id' }); return; }
        const patch = {};
        if (body.enabled !== undefined) patch.enabled = body.enabled === true;
        if (body.every_ms !== undefined) patch.everyMs = Number(body.every_ms);
        const r = bridge.tasks.configure(id, patch);
        audit(bridge, 'configure', { id, ...patch }, r.ok === true, r.error || '');
        sendJson(res, r.ok ? 200 : 400, { ok: r.ok === true, data: { task: r.task }, error: r.error });
        return;
      }
      sendJson(res, 400, { ok: false, error: '未知 action：' + action });
    }),
  };
}
