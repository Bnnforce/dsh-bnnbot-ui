/**
 * tasks-route.test.mjs — 任务中心端点（管理桥）
 *
 * 守住：没桥给 503（不静默成功）、GET 列表、POST run/configure、坏 JSON 400。
 */

import { fakeRes } from '../helpers.mjs';
import { createSuite } from '../harness.mjs';
import { tasksRoutes, adminBridge, ADMIN_SYMBOL } from '../../lib/routes/tasks.js';

const s = createSuite('tasks-route');

/** 极简请求对象。 */
function req(method, body) {
  return { method, body };
}

/** 读 body 的桩。 */
async function readJsonBody(r) {
  if (r.body === undefined) throw new Error('no body');
  return r.body;
}

/** 发 JSON 的桩：走 fakeRes 的 writeHead/end，断言用 res.json 读回。 */
function sendJson(res, code, obj) {
  res.writeHead(code);
  res.end(JSON.stringify(obj));
}

const routes = tasksRoutes({ guarded: (fn) => fn, readJsonBody, sendJson });

await s.t('路由清单只有一个端点', () => {
  s.eq(Object.keys(routes), ['/bnnbot/tasks'], '路由');
});

await s.t('没有桥 → 503 并说明原因', async () => {
  const saved = globalThis[ADMIN_SYMBOL];
  delete globalThis[ADMIN_SYMBOL];
  const res = fakeRes();
  await routes['/bnnbot/tasks'](req('GET'), res);
  s.eq(res.code, 503, '503');
  s.ok(String(res.json.error).includes('未启用'), '说明原因');
  if (saved !== undefined) globalThis[ADMIN_SYMBOL] = saved;
});

await s.t('GET：返回任务列表', async () => {
  globalThis[ADMIN_SYMBOL] = { tasks: { list: () => [{ id: 'memory_gc', label: '清理' }], run: async () => ({ ok: true }) } };
  const res = fakeRes();
  await routes['/bnnbot/tasks'](req('GET'), res);
  s.eq(res.code, 200, '200');
  s.eq(res.json.data.tasks[0].id, 'memory_gc', '列表');
});

await s.t('POST run：转发到桥', async () => {
  const calls = [];
  globalThis[ADMIN_SYMBOL] = {
    tasks: {
      list: () => [],
      run: async (id) => { calls.push(['run', id]); return { ok: true, id, detail: 'ok' }; },
      configure: (id, patch) => { calls.push(['configure', id, patch]); return { ok: true, task: { id } }; },
    },
  };
  const res = fakeRes();
  await routes['/bnnbot/tasks'](req('POST', { action: 'run', id: 'memory_gc' }), res);
  s.eq(res.code, 200, '200');
  s.eq(calls[0], ['run', 'memory_gc'], '调用参数');
  s.eq(res.json.data.result.detail, 'ok', '结果透传');
});

await s.t('POST configure：透传开关与周期', async () => {
  const calls = [];
  globalThis[ADMIN_SYMBOL] = {
    tasks: {
      list: () => [],
      run: async () => ({ ok: true }),
      configure: (id, patch) => { calls.push([id, patch]); return { ok: true, task: { id } }; },
    },
  };
  const res = fakeRes();
  await routes['/bnnbot/tasks'](req('POST', { action: 'configure', id: 'life', enabled: false, every_ms: 7200000 }), res);
  s.eq(res.code, 200, '200');
  s.eq(calls[0], ['life', { enabled: false, everyMs: 7200000 }], '参数');
});

await s.t('POST：缺 id / 未知 action / 坏 JSON', async () => {
  globalThis[ADMIN_SYMBOL] = { tasks: { list: () => [], run: async () => ({ ok: true }), configure: () => ({ ok: true }) } };
  let res = fakeRes();
  await routes['/bnnbot/tasks'](req('POST', { action: 'run' }), res);
  s.eq(res.code, 400, '缺 id 400');

  res = fakeRes();
  await routes['/bnnbot/tasks'](req('POST', { action: 'nope', id: 'x' }), res);
  s.eq(res.code, 400, '未知 action 400');

  res = fakeRes();
  await routes['/bnnbot/tasks'](req('POST', undefined), res);
  s.eq(res.code, 400, '坏 JSON 400');
});

await s.t('adminBridge：桥不完整视为没有', () => {
  globalThis[ADMIN_SYMBOL] = { tasks: {} };
  s.eq(adminBridge(), null, '缺 list');
  globalThis[ADMIN_SYMBOL] = { tasks: { list: () => [] } };
  s.ok(adminBridge() !== null, '有 list 即有效');
});

s.done();
