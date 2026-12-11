import { fakeRes } from '../helpers.mjs';
/**
 * maintenance-route.test.mjs — 面板维护端点
 *
 * 面板不实现清理逻辑，动态调业务包。这里验证：能载入业务包、
 * GET 只报不动、POST 缺 apply 明确拒绝、POST 带 apply 真的移动文件。
 */

import { join } from 'node:path';
import { mkdirSync, writeFileSync, utimesSync, existsSync } from 'node:fs';
import { createSuite, makeTempDir } from '../harness.mjs';
import { settingsToken, TOKEN_HEADER } from '../../lib/routes/auth.js';
import { loadBusinessMaintenance, maintenanceRoutes } from '../../lib/routes/maintenance.js';

const s = createSuite('maintenance-route');
const DAY = 86400000;
const OLD = (Date.now() - 60 * DAY) / 1000;

const home = makeTempDir('ui-maint-home-');
process.env.DSH_HOME = home;

const REG = {
  version: 1,
  counts: { kinds: 0, configs: 0, states: 0, logs: 1, caches: 0 },
  kinds: {}, configs: {}, states: {},
  logs: { old: { path: 'logs/old.log', writer: 'extension', retentionDays: 30, legacy: null } },
  caches: {},
};

function build() {
  const ws = makeTempDir('ui-maint-ws-');
  const ud = join(ws, 'Bot', '用户数据');
  mkdirSync(join(ud, 'logs'), { recursive: true });
  writeFileSync(join(ud, 'logs', 'old.log'), 'x'.repeat(80), 'utf8');
  utimesSync(join(ud, 'logs', 'old.log'), OLD, OLD);
  writeFileSync(join(ud, '_registry.json'), JSON.stringify(REG), 'utf8');
  return { ws, ud, paths: { userData: ud, registry: join(ud, '_registry.json') } };
}
const env = build();

function fakeReq(opts) {
  const o = opts || {};
  const handlers = {};
  const req = {
    url: o.url || '/bnnbot/data/maintenance',
    method: o.method || 'GET',
    socket: { remoteAddress: '127.0.0.1' },
    headers: Object.assign({ 'sec-fetch-site': 'same-origin' }, { [TOKEN_HEADER]: settingsToken() }),
    on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
  };
  setImmediate(() => {
    for (const fn of handlers.data || []) fn(Buffer.from(o.body ? JSON.stringify(o.body) : ''));
    for (const fn of handlers.end || []) fn();
  });
  return req;
}

await s.t('能载入业务包的维护模块', async () => {
  const m = await loadBusinessMaintenance();
  s.ok(m && typeof m.scan === 'function', 'scan');
  s.ok(typeof m.cleanup === 'function', 'cleanup');
});

const routes = maintenanceRoutes({
  getPaths: () => ({ paths: env.paths, source: 'snapshot' }),
  getRegistry: () => REG,
});

await s.t('GET 只报不动', async () => {
  const res = fakeRes();
  await routes['/bnnbot/data/maintenance'](fakeReq({ method: 'GET' }), res);
  s.eq(res.json.ok, true, 'ok');
  s.eq(res.json.data && res.json.data.ok, true, 'data.ok');
  s.eq(res.json.data.expiredFiles, 1, '过期 1');
  s.eq(existsSync(join(env.ud, 'logs', 'old.log')), true, '文件还在');
});

await s.t('POST 缺 apply 明确拒绝', async () => {
  const res = fakeRes();
  await routes['/bnnbot/data/maintenance'](fakeReq({ method: 'POST', body: {} }), res);
  s.eq(res.json.ok, false, 'ok');
  s.has(res.json.error, 'apply', 'error');
  s.eq(existsSync(join(env.ud, 'logs', 'old.log')), true, '没动文件');
});

await s.t('POST 带 apply 真的移动', async () => {
  const res = fakeRes();
  await routes['/bnnbot/data/maintenance'](fakeReq({ method: 'POST', body: { apply: true } }), res);
  s.eq(res.json.ok, true, 'ok');
  s.eq(res.json.data && typeof res.json.data.moved === 'number', true, 'data.moved');
  s.eq(res.json.data.moved, 1, 'moved');
  s.eq(existsSync(join(env.ud, 'logs', 'old.log')), false, '原位置没了');
  s.eq(existsSync(res.json.data.trashDir), true, '归档目录存在');
});

await s.t('没有注册表时给出明确原因', async () => {
  const r2 = maintenanceRoutes({ getPaths: () => ({ paths: env.paths }), getRegistry: () => null });
  const res = fakeRes();
  await r2['/bnnbot/data/maintenance'](fakeReq({ method: 'GET' }), res);
  s.eq(res.json.ok, false, 'ok');
  s.has(res.json.error, '注册表', 'error');
});

s.done();
