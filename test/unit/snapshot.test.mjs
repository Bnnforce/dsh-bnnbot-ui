/**
 * snapshot.test.mjs — 路径快照读取与兜底推导
 */

import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createSuite, makeTempDir } from '../harness.mjs';

const home = makeTempDir('ui-snap-');
process.env.DSH_HOME = home;

const { readPaths, derivePaths, snapshotPath } = await import('../../lib/shared/snapshot.js');

const s = createSuite('snapshot');
const snapFile = snapshotPath();

await s.t('快照不存在时兜底推导并给出原因', () => {
  const r = readPaths(snapFile);
  s.eq(r.source, 'fallback', 'source');
  s.eq(r.reason, '快照不存在', 'reason');
  s.ok(r.paths.userData.endsWith('/Bot/用户数据'), 'userData 形状');
  s.ok(r.paths.registry.endsWith('_registry.json'), 'registry');
});

await s.t('六类数据根都在兜底结果里', () => {
  const p = derivePaths().paths;
  for (const key of ['content', 'config', 'state', 'logs', 'cache', 'archive']) {
    s.ok(p[key] === join(p.userData, key), key);
  }
});

await s.t('环境变量可覆盖兜底推导', () => {
  const prevWs = process.env.BNN_WORKSPACE_ROOT;
  const prevDr = process.env.QQBOT_DATA_ROOT;
  process.env.BNN_WORKSPACE_ROOT = '/tmp/ws-x';
  process.env.QQBOT_DATA_ROOT = '/tmp/dr-x';
  try {
    const p = readPaths('/nonexistent/snap.json').paths;
    s.eq(p.workspace, '/tmp/ws-x', 'workspace');
    s.eq(p.userData, '/tmp/ws-x/Bot/用户数据', 'userData');
    s.eq(p.dataRoot, '/tmp/dr-x', 'dataRoot');
  } finally {
    if (prevWs === undefined) delete process.env.BNN_WORKSPACE_ROOT; else process.env.BNN_WORKSPACE_ROOT = prevWs;
    if (prevDr === undefined) delete process.env.QQBOT_DATA_ROOT; else process.env.QQBOT_DATA_ROOT = prevDr;
  }
});

await s.t('合法快照优先于兜底', () => {
  mkdirSync(join(home, 'data', 'dsh-bnnbot', 'state'), { recursive: true });
  writeFileSync(snapFile, JSON.stringify({
    generatedAt: '2026-12-10T00:00:00.000Z',
    version: 1,
    paths: { userData: '/snap/用户数据', registry: '/snap/用户数据/_registry.json', content: '/snap/用户数据/content' },
  }), 'utf8');
  const r = readPaths();
  s.eq(r.source, 'snapshot', 'source');
  s.eq(r.paths.userData, '/snap/用户数据', 'userData');
  s.eq(r.generatedAt, '2026-12-10T00:00:00.000Z', 'generatedAt');
});

await s.t('快照缺 userData → 回退兜底并说明', () => {
  writeFileSync(snapFile, JSON.stringify({ version: 1, paths: { content: '/only/content' } }), 'utf8');
  const r = readPaths();
  s.eq(r.source, 'fallback', 'source');
  s.eq(r.reason, '快照缺少 userData', 'reason');
});

await s.t('快照损坏 → 回退兜底并说明', () => {
  writeFileSync(snapFile, '{broken json', 'utf8');
  const r = readPaths();
  s.eq(r.source, 'fallback', 'source');
  s.has(r.reason, '快照损坏', 'reason');
});

s.done();
