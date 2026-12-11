/**
 * plugins-route.test.mjs — 我们自己的插件：装没装 / 版本 / 更新
 *
 * 只测逻辑（npm 查询注入假函数，不联网）。
 */

import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createSuite, makeTempDir } from '../harness.mjs';
import { fakeRes } from '../helpers.mjs';

const s = createSuite('plugins-route');
const home = makeTempDir('ui-plugins-');
process.env.DSH_HOME = home;
process.env.DSH_PROFILE = 'web';

const { idOfPackage, isOutdated, listPlugins, pluginsRoutes, updatePlugin } = await import('../../lib/routes/plugins.js');

const dir = join(home, 'profiles', 'web');
mkdirSync(join(dir, 'node_modules', 'dsh-bnnbot'), { recursive: true });
mkdirSync(join(dir, 'node_modules', 'dsh-bnnbot-ui'), { recursive: true });

await s.t('idOfPackage：包名 → id', () => {
  s.eq(idOfPackage('dsh-bnnbot'), 'bnnbot', 'dsh-bnnbot');
  s.eq(idOfPackage('@zaofan/dsh-qqbot'), 'qqbot', '@zaofan');
});

await s.t('isOutdated：版本比较', () => {
  s.eq(isOutdated('0.30.0', '0.30.1'), true, '小版本落后');
  s.eq(isOutdated('0.30.0', '0.30.0'), false, '相同');
  s.eq(isOutdated('1.0.0', '0.9.0'), false, '本地更高');
  s.eq(isOutdated('', '1.0.0'), false, '没版本不算');
});

await s.t('列我们的插件（含安装状态）', async () => {
  writeFileSync(join(dir, 'node_modules', 'dsh-bnnbot', 'package.json'), JSON.stringify({ name: 'dsh-bnnbot', version: '0.30.0' }), 'utf8');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { 'dsh-bnnbot': 'link:./x' } }), 'utf8');
  const r = await listPlugins(false, { fetchLatest: async () => '0.30.1' });
  s.eq(r.items.length, 5, '固定 5 个插件');
  const by = {};
  for (const x of r.items) by[x.pkg] = x;
  s.eq(by['dsh-bnnbot'].installed, true, 'bnnbot 已装');
  s.eq(by['dsh-bnnbot'].version, '0.30.0', '版本读到');
  s.eq(by['dsh-bnnbot'].outdated, true, '可更新');
  s.eq(by['bnn-custom'].installed, false, '扩展包未装');
});

await s.t('端点：200 + data', async () => {
  const routes = pluginsRoutes({ guarded: (fn) => fn });
  const res = fakeRes();
  await routes['/bnnbot/plugins']({ method: 'GET', url: '/bnnbot/plugins' }, res);
  s.eq(res.code, 200, '200');
  s.ok(Array.isArray(res.json.data.items), '有 items');
});

await s.t('更新：白名单 / 本地安装 / 注入 runner', async () => {
  const r1 = await updatePlugin('not-ours', { run: async () => ({ ok: true }) });
  s.eq(r1.ok, false, '非白名单拒绝');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { 'dsh-bnnbot': 'link:./x' } }), 'utf8');
  const r2 = await updatePlugin('dsh-bnnbot', { run: async () => ({ ok: true }) });
  s.eq(r2.ok, false, '本地 link 安装拒绝');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { 'dsh-plugin-bilibili': '^0.2.1' } }), 'utf8');
  const r3 = await updatePlugin('dsh-plugin-bilibili', { run: async () => ({ ok: true, output: 'added' }) });
  s.eq(r3.ok, true, '注入 runner 成功');
  s.eq(r3.restartRequired, true, '提示需要重启');
});

s.done();
