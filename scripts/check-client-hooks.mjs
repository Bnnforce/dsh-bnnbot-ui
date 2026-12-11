#!/usr/bin/env node
/**
 * check-client-hooks.mjs — 防止「少解构一个 hook」导致整页空白
 *
 * 事故（2026-12-11）：Section 用了 useRef，但顶部只解构了
 * useState/useEffect/useCallback ⇒ render 时 ReferenceError
 * ⇒ 设置页只剩 DSH 外壳，看起来像空白。
 */

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const FILE = join(ROOT, 'client', 'settings.js');
const src = readFileSync(FILE, 'utf8');

const used = new Set([...src.matchAll(/\b(use[A-Z][A-Za-z]+)\s*\(/g)].map((m) => m[1]));
const m = src.match(/const \{ ([^}]+) \} = React;/);
const declared = new Set(m ? m[1].split(',').map((x) => x.trim()).filter(Boolean) : []);

const missing = [...used].filter((x) => !declared.has(x));
console.log('用到的 hook: ' + [...used].join(', '));
console.log('已解构: ' + [...declared].join(', '));

if (missing.length) {
  console.log('');
  console.log('✗ 缺少解构: ' + missing.join(', '));
  console.log('  修法：const { ' + [...declared, ...missing].join(', ') + ' } = React;');
  process.exit(1);
}
console.log('结果：hook 全部已解构');
