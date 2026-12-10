#!/usr/bin/env node
/**
 * scripts/check.mjs — 发布前检查（面板包）
 *
 * 比业务包多查一条：**客户端模块 id 必须精确等于包名**。
 * 这是本仓库踩过的坑：复制插件后改了包名忘了改 id，
 * 症状是宿主端点 200、挂载日志正常，但设置页就是不出现。
 *
 * 用法：node scripts/check.mjs
 */

import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAllTests } from '../test/run.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
let failed = 0;
const bad = (m) => { failed += 1; console.log('  ✗ ' + m); };
const good = (m) => console.log('  ✓ ' + m);

function walk(dir, filter) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) out.push(...walk(abs, filter));
    else if (!filter || filter(name)) out.push(abs);
  }
  return out;
}

console.log('① 结构检查');
if (existsSync(join(ROOT, 'src'))) bad('不该有 src/');
const tsFiles = walk(ROOT, (n) => n.endsWith('.ts'));
if (tsFiles.length) bad('不该有 .ts 文件：' + tsFiles.map((f) => relative(ROOT, f)).join(', '));
for (const must of ['package.json', 'LICENSE', 'cordis.patch.yml', 'lib/index.js', 'client/settings.js', 'README.md', 'CHANGELOG.md']) {
  if (!existsSync(join(ROOT, must))) bad('缺 ' + must);
}
if (!failed) good('结构合规');

console.log('② 客户端模块 id 与包名一致');
try {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const client = readFileSync(join(ROOT, 'client/settings.js'), 'utf8');
  const m = /__ModuleLoader__\.load\(\{[\s\S]*?id:\s*'([^']+)'/.exec(client);
  if (!m) bad('client/settings.js 里找不到 __ModuleLoader__.load({ id: ... })');
  else if (m[1] !== pkg.name) bad('客户端 id（' + m[1] + '）≠ 包名（' + pkg.name + '）—— 设置页不会出现');
  else good('客户端 id = ' + pkg.name);
  if (!pkg.dsh || !pkg.dsh.client || pkg.dsh.client.platform !== 'web') bad('package.json 缺 dsh.client.platform=web');
  if (!pkg.exports || !pkg.exports['./client']) bad('package.json 缺 exports["./client"]');
  if (pkg.main !== 'lib/index.js') bad('package.json main 应为 lib/index.js');
} catch (e) {
  bad('读 package.json 失败：' + (e instanceof Error ? e.message : String(e)));
}

console.log('③ 卫生检查');
const scan = [...walk(join(ROOT, 'lib'), (n) => n.endsWith('.js')), ...walk(join(ROOT, 'client'), (n) => n.endsWith('.js'))];
let dirty = 0;
for (const file of scan) {
  const rel = relative(ROOT, file);
  const text = readFileSync(file, 'utf8');
  if (/\bTODO\b|\bFIXME\b/.test(text)) { bad('留了 TODO/FIXME：' + rel); dirty += 1; }
  if (/sk-[A-Za-z0-9]{16,}/.test(text)) { bad('疑似密钥：' + rel); dirty += 1; }
  if (/\/storage\/emulated\/0\/DSH/.test(text) && !rel.endsWith(join('shared', 'snapshot.js'))) {
    bad('写死了设备路径：' + rel);
    dirty += 1;
  }
}
if (!dirty) good('无 TODO、无密钥、无写死路径（snapshot.js 的兜底候选除外）');

console.log('④ 版本一致性');
try {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  if (!changelog.includes(pkg.version)) bad('CHANGELOG 里找不到当前版本 ' + pkg.version);
  else good('版本 ' + pkg.version + ' 与 CHANGELOG 对应');
} catch (e) {
  bad('版本检查失败：' + (e instanceof Error ? e.message : String(e)));
}

console.log('⑤ 测试');
const r = await runAllTests();
if (r.failed) bad(r.failed + ' 个用例文件失败');
else good('全部用例通过');

console.log('');
console.log(failed ? '结果：' + failed + ' 个问题（见 ✗）' : '结果：全部通过');
process.exitCode = failed ? 1 : 0;
