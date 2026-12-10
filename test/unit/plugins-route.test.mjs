/**
 * plugins-route.test.mjs — 插件启用状态（只读）
 *
 * 守住：包名→id 规则、patch disabled 解析、缺 profile 给明确错误。
 */

import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createSuite, makeTempDir } from '../harness.mjs';
import { fakeRes } from '../helpers.mjs';

const s = createSuite('plugins-route');
const home = makeTempDir('ui-plugins-');
process.env.DSH_HOME = home;
process.env.DSH_PROFILE = 'web';

const { listPlugins, idOfPackage, patchStateOf, pluginsRoutes } = await import('../../lib/routes/plugins.js');

const dir = join(home, 'profiles', 'web');
mkdirSync(dir, { recursive: true });

await s.t('idOfPackage：包名 → cordis id', () => {
  s.eq(idOfPackage('dsh-bnnbot'), 'bnnbot', 'dsh-bnnbot');
  s.eq(idOfPackage('dsh-bnnbot-ui'), 'bnnbot-ui', 'dsh-bnnbot-ui');
  s.eq(idOfPackage('@zaofan/dsh-qqbot'), 'qqbot', '@zaofan');
  s.eq(idOfPackage('dsh-bnnbotbox'), 'bnnbotbox', 'bnnbotbox');
});

await s.t('patchStateOf：块存在与否要分开', () => {
  const text = ['- id: a', '  disabled: true', '- id: b', '  name: x', '- id: c', '  disabled: false'].join('\n');
  s.eq(patchStateOf(text, 'a'), { declared: true, disabled: true }, 'a 停用');
  s.eq(patchStateOf(text, 'b'), { declared: true, disabled: null }, 'b 声明未写');
  s.eq(patchStateOf(text, 'c'), { declared: true, disabled: false }, 'c 启用');
  s.eq(patchStateOf(text, 'zzz'), { declared: false, disabled: null }, '不存在');
});

await s.t('缺少 profile/package.json → 明确错误', () => {
  const r = listPlugins();
  s.eq(r.ok, false, '不 ok');
  s.has(r.error, '找不到', '说明原因');
});

await s.t('正常读取：业务插件带启用状态、跳过工具链依赖', () => {
  writeFileSync(join(dir, 'package.json'), JSON.stringify({
    dependencies: { 'dsh-bnnbot': 'link:', 'dsh-bnnbot-ui': 'link:', '@zaofan/dsh-qqbot': '1.0.0', '@napi-rs/canvas': '1' },
  }), 'utf8');
  writeFileSync(join(dir, 'cordis.patch.yml'), ['- id: bnnbot', '  name: dsh-bnnbot', '- id: bnntasks-ui', '  disabled: true'].join('\n'), 'utf8');
  const r = listPlugins();
  s.eq(r.ok, true, 'ok');
  s.eq(r.data.items.length, 3, '三个（跳过 @napi-rs）');
  const by = {};
  for (const x of r.data.items) by[x.pkg] = x;
  s.eq(by['dsh-bnnbot'].enabled, true, 'bnnbot 启用');
  s.eq(by['dsh-bnnbot'].declared, true, '在 patch 里声明');
  s.eq(by['@zaofan/dsh-qqbot'].declared, false, 'qqbot 未声明');
});

await s.t('端点：200 + data', async () => {
  const routes = pluginsRoutes({ guarded: (fn) => fn });
  const res = fakeRes();
  await routes['/bnnbot/plugins']({ method: 'GET' }, res);
  s.eq(res.code, 200, '200');
  s.ok(Array.isArray(res.json.data.items), '有 items');
});

s.done();
