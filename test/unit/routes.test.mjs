import { fakeRes } from '../helpers.mjs';
/**
 * routes.test.mjs — data / paths 端点（含鉴权链路）
 */

import { join } from 'node:path';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createSuite, makeTempDir } from '../harness.mjs';

const home = makeTempDir('ui-routes-');
process.env.DSH_HOME = home;

const { settingsToken, TOKEN_HEADER } = await import('../../lib/routes/auth.js');
const { listData, readEntry, dataRoutes } = await import('../../lib/routes/data.js');
const { listPaths, quickCheck, pathsRoutes } = await import('../../lib/routes/paths.js');

const s = createSuite('routes');

const WS = makeTempDir('ui-ws-');
const UD = join(WS, 'Bot', '用户数据');

function makeEnv() {
  mkdirSync(join(UD, 'content', 'points'), { recursive: true });
  mkdirSync(join(UD, 'content', 'memory', 'groups', 'G1'), { recursive: true });
  mkdirSync(join(UD, 'config'), { recursive: true });
  mkdirSync(join(UD, 'logs'), { recursive: true });
  writeFileSync(join(UD, 'content', 'points', 'U1.json'), JSON.stringify({ balance: 7 }), 'utf8');
  writeFileSync(join(UD, 'content', 'memory', 'groups', 'G1', 'a.md'), '# 群\n', 'utf8');
  writeFileSync(join(UD, 'config', 'game.json'), JSON.stringify({ a: 1 }), 'utf8');
  writeFileSync(join(UD, '_registry.json'), JSON.stringify({
    version: 1,
    counts: { kinds: 2, configs: 1, states: 0, logs: 0, caches: 0 },
    kinds: {
      points: { label: '积分', path: 'content/points', format: 'json-per-user', scope: 'user', writer: 'extension', readable: true, writable: 'owner' },
      memory: { label: '群记忆', path: 'content/memory', format: 'markdown', scope: 'group', writer: 'extension', readable: true, writable: 'owner' },
    },
    configs: { game: { label: '玩法', path: 'config/game.json', writer: 'extension' } },
    states: {}, logs: {}, caches: {},
  }, null, 2), 'utf8');
}
makeEnv();

const PATHS = {
  userData: UD,
  registry: join(UD, '_registry.json'),
  content: join(UD, 'content'),
  config: join(UD, 'config'),
  state: join(UD, 'state'),
  logs: join(UD, 'logs'),
  cache: join(UD, 'cache'),
  archive: join(UD, 'archive'),
  workspace: WS,
  bot: join(WS, 'Bot'),
  dataRoot: join(WS, 'Bot', 'dshqqbot'),
};

function fakeReq(opts) {
  const o = opts || {};
  const headers = Object.assign({ 'sec-fetch-site': 'same-origin' }, o.headers || {});
  if (o.token !== null) headers[TOKEN_HEADER] = o.token || settingsToken();
  return { url: o.url || '/', socket: { remoteAddress: o.addr || '127.0.0.1' }, headers };
}

await s.t('listData 汇总六段与 kind 清单', () => {
  const d = listData(PATHS);
  s.eq(d.ok, true, 'ok');
  s.eq(d.root, UD, 'root');
  s.eq(d.totalEntries, 3, 'totalEntries');
  s.eq(d.sections.map((x) => x.key), ['kinds', 'configs', 'states', 'logs', 'caches', 'archive'], 'sections');
  const kinds = d.sections.find((x) => x.key === 'kinds');
  s.eq(kinds.declared, 2, 'kinds declared');
  s.eq(kinds.present, 2, 'kinds present');
  s.ok(kinds.bytes > 0, 'kinds bytes');
  s.eq(d.kinds.map((x) => x.id), ['points', 'memory'], 'kinds 清单');
  s.eq(d.kinds[0].writable, 'owner', 'writable');
  s.eq(d.kinds[0].present, true, 'present');
});

await s.t('listData 注册表缺失返回 ok:false', () => {
  const d = listData({ userData: UD, registry: join(UD, 'nope.json') });
  s.eq(d.ok, false, 'ok');
  s.has(d.error, '注册表', 'error');
});

await s.t('readEntry 读文件并截断', () => {
  const d = readEntry(PATHS, 'kinds', 'points');
  s.eq(d.ok, true, 'ok');
  s.eq(d.type, 'dir', '目录类型');
  s.ok(d.files.some((f) => f.name === 'U1.json'), '文件清单');
});

await s.t('readEntry 读单文件条目', () => {
  const d = readEntry(PATHS, 'configs', 'game');
  s.eq(d.ok, true, 'ok');
  s.eq(d.type, 'file', 'type');
  s.has(d.text, '"a":1', 'text');
  s.eq(d.truncated, false, 'truncated');
});

await s.t('readEntry 拒绝未知分类与不存在的 id', () => {
  s.has(readEntry(PATHS, 'nope', 'x').error, '未知分类', '未知分类');
  s.has(readEntry(PATHS, 'kinds', 'nope').error, '注册表里没有', '未知 id');
});

await s.t('readEntry 拒绝路径穿越（注册表被改坏也不越界）', () => {
  const bad = join(WS, 'bad-registry.json');
  writeFileSync(bad, JSON.stringify({ version: 1, kinds: { evil: { path: '../../../etc/passwd' } }, configs: {}, states: {}, logs: {}, caches: {} }), 'utf8');
  const d = readEntry({ userData: UD, registry: bad }, 'kinds', 'evil');
  s.eq(d.ok, false, 'ok');
  s.has(d.error, '不合法', 'error');
});

await s.t('readEntry 未落盘返回 present:false', () => {
  writeFileSync(join(UD, 'config', 'missing.json'), '', 'utf8');
  const bad = join(WS, 'reg2.json');
  writeFileSync(bad, JSON.stringify({ version: 1, kinds: {}, configs: { x: { path: 'config/missing.json' } }, states: {}, logs: {}, caches: {} }), 'utf8');
  const d = readEntry({ userData: UD, registry: bad }, 'configs', 'x');
  s.eq(d.present, true, '文件存在');
  rmSync(join(UD, 'config', 'missing.json'), { force: true });
  const d2 = readEntry({ userData: UD, registry: bad }, 'configs', 'x');
  s.eq(d2.present, false, '文件不存在');
  s.eq(d2.type, 'missing', 'type');
});

await s.t('listPaths 给出行与只读标记', () => {
  const d = listPaths({ paths: PATHS, source: 'snapshot' });
  s.eq(d.ok, true, 'ok');
  s.eq(d.source, 'snapshot', 'source');
  const byKey = {};
  for (const r of d.rows) byKey[r.key] = r;
  s.eq(byKey.userData.exists, true, 'userData 存在');
  s.eq(byKey.userData.readonly, false, 'userData 可改');
  s.eq(byKey.workspace.readonly, true, 'workspace 只读');
  s.ok(d.rows.length >= 10, '行数');
});

await s.t('quickCheck 正常环境通过', () => {
  const r = quickCheck(PATHS);
  s.eq(r.ok, true, 'ok');
  s.eq(r.registered, 3, 'registered');
  s.eq(r.present, 3, 'present');
  s.eq(r.errors, [], 'errors');
});

await s.t('quickCheck 抓到孤儿目录', () => {
  mkdirSync(join(UD, 'content', 'orphan'), { recursive: true });
  const r = quickCheck(PATHS);
  s.eq(r.ok, false, 'ok');
  s.ok(r.errors.some((e) => e.includes('孤儿目录')), 'errors');
  rmSync(join(UD, 'content', 'orphan'), { recursive: true, force: true });
});

await s.t('quickCheck 抓到 content 根下散文件', () => {
  writeFileSync(join(UD, 'content', 'stray.json'), '{}', 'utf8');
  const r = quickCheck(PATHS);
  s.ok(r.errors.some((e) => e.includes('不该放文件')), 'errors');
  rmSync(join(UD, 'content', 'stray.json'), { force: true });
});

await s.t('quickCheck 注册表缺失判异常', () => {
  const r = quickCheck({ userData: UD, registry: join(UD, 'nope.json'), content: join(UD, 'content') });
  s.eq(r.ok, false, 'ok');
  s.ok(r.errors.some((e) => e.includes('0 条数据')), '0 条判异常');
});

await s.t('data 路由：带令牌 200，无令牌 403', async () => {
  const routes = dataRoutes({ getPaths: () => ({ paths: PATHS, source: 'snapshot' }) });
  s.eq(Object.keys(routes).sort(), ['/bnnbot/data/list', '/bnnbot/data/read'], '路由清单');

  const okRes = fakeRes();
  await routes['/bnnbot/data/list'](fakeReq(), okRes);
  s.eq(okRes.code, 200, '200');
  s.eq(okRes.json.data.totalEntries, 3, '数据');

  const badRes = fakeRes();
  await routes['/bnnbot/data/list'](fakeReq({ token: null }), badRes);
  s.eq(badRes.code, 403, '403');
});

await s.t('data 路由：read 缺参数返回 ok:false', async () => {
  const routes = dataRoutes({ getPaths: () => ({ paths: PATHS, source: 'snapshot' }) });
  const res = fakeRes();
  await routes['/bnnbot/data/read'](fakeReq({ url: '/bnnbot/data/read' }), res);
  s.eq(res.json.ok, false, 'ok');
  s.has(res.json.error, 'section', 'error');
});

await s.t('paths 路由：list 与 check', async () => {
  const routes = pathsRoutes({ getPaths: () => ({ paths: PATHS, source: 'snapshot' }) });
  s.eq(Object.keys(routes).sort(), ['/bnnbot/paths/check', '/bnnbot/paths/info', '/bnnbot/paths/list'], '路由清单');

  const res1 = fakeRes();
  await routes['/bnnbot/paths/list'](fakeReq(), res1);
  s.eq(res1.json.ok, true, 'list ok');

  const res2 = fakeRes();
  await routes['/bnnbot/paths/check'](fakeReq(), res2);
  s.eq(res2.json.data.ok, true, 'check ok');
  s.eq(res2.json.data.registered, 3, 'registered');
});

s.done();
