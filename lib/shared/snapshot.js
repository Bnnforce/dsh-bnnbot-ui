/**
 * snapshot.js — 读业务包写的路径快照
 *
 * UI 包**不依赖业务包运行**：只读这个 JSON 拿路径。
 * 快照缺失时按同一套推导规则兜底（本地路径不会经常变）。
 *
 * @module dsh-bnnbot-ui/shared/snapshot
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

/** 快照文件默认位置。 */
export function snapshotPath() {
  const home = String(process.env.DSH_HOME ?? '').trim() || join(homedir(), '.dsh');
  return join(home, 'data', 'dsh-bnnbot', 'state', 'paths.snapshot.json');
}

/**
 * 读快照。
 *
 * @param {string} [file]
 * @returns {{ok:boolean, generatedAt?:string, paths:Record<string,string>, source:'snapshot'|'fallback', reason?:string}}
 */
export function readPaths(file) {
  const p = file || snapshotPath();
  try {
    if (existsSync(p)) {
      const raw = JSON.parse(readFileSync(p, 'utf8'));
      if (raw && raw.paths && typeof raw.paths === 'object' && raw.paths.userData) {
        return { ok: true, generatedAt: raw.generatedAt, paths: raw.paths, source: 'snapshot' };
      }
      return { ...derivePaths(), reason: '快照缺少 userData' };
    }
  } catch (e) {
    return { ...derivePaths(), reason: '快照损坏：' + (e instanceof Error ? e.message : String(e)) };
  }
  return { ...derivePaths(), reason: '快照不存在' };
}

/**
 * 兜底推导（快照拿不到时用，与业务包 resolve.js 规则一致）。
 *
 * @returns {{ok:boolean, paths:Record<string,string>, source:'fallback'}}
 */
export function derivePaths() {
  const env = (n) => String(process.env[n] ?? '').trim();
  const workspace = env('BNN_WORKSPACE_ROOT') || '/storage/emulated/0/DSH';
  const bot = join(workspace, 'Bot');
  const userData = join(bot, '用户数据');
  const dataRoot = env('QQBOT_DATA_ROOT') || join(bot, 'dshqqbot');
  const home = env('DSH_HOME') || join(homedir(), '.dsh');
  return {
    ok: true,
    source: 'fallback',
    paths: {
      workspace,
      bot,
      dshHome: home,
      dataRoot,
      userData,
      content: join(userData, 'content'),
      config: join(userData, 'config'),
      state: join(userData, 'state'),
      logs: join(userData, 'logs'),
      cache: join(userData, 'cache'),
      archive: join(userData, 'archive'),
      registry: join(userData, '_registry.json'),
    },
  };
}
