/**
 * dsh-bnnbot-ui — 用户数据面板（宿主侧入口）
 *
 * 只挂 HTTP 端点，不碰业务逻辑：
 *
 *   GET  /bnnbot/handshake      换令牌（loopback + 同站）
 *   GET  /bnnbot/data/list      全部数据总览
 *   GET  /bnnbot/data/read      读一条（?section=&id=）
 *   GET  /bnnbot/paths/list     路径表
 *   GET  /bnnbot/paths/check    面板级一致性检查
 *
 * **不依赖业务包运行**：路径从业务包写的快照读，快照不在就按同一套规则兜底。
 * **只读**：没有任何写端点（见 README 已知限制）。
 *
 * 注册方式照 dsh-bnnstatus-ui（2026-12-05 踩过）：
 *   ctx.inject(['webServer']) → webCtx.effect(() => webServer.register({kind,path,handler}))
 *
 * @module dsh-bnnbot-ui
 */

import { readFileSync } from 'node:fs';
import { settingsToken, sendJson, TOKEN_GLOBAL, isLoopback, isSameOriginPage } from './routes/auth.js';
import { readPaths } from './shared/snapshot.js';
import { dataRoutes } from './routes/data.js';
import { pathsRoutes } from './routes/paths.js';
import { maintenanceRoutes } from './routes/maintenance.js';
import { tasksRoutes } from './routes/tasks.js';
import { pluginsRoutes } from './routes/plugins.js';
import { registryPathsRoutes } from './routes/registry-paths.js';
import { statusRoutes } from './routes/status.js';
import { contentRoutes } from './routes/content.js';
import { logsRoutes } from './routes/logs.js';
import { selftestRoutes } from './routes/selftest.js';
import { modulesRoutes } from './routes/modules.js';
import { modulesAdminRoutes } from './routes/modules-admin.js';

export const name = 'bnnbot-ui';

/** 只依赖 webServer，由 inject 显式声明（不依赖业务包）。 */
export const inject = [];

let installed = false;

/**
 * 当前路径（每次请求重读快照，业务包改了路径不用重启面板）。
 *
 * @returns {{paths:Record<string,string>, source:string, reason?:string, generatedAt?:string}}
 */
export function currentPaths() {
  try {
    const b = globalThis[Symbol.for('bnnbot.admin.v1')];
    const info = b && b.paths && typeof b.paths.info === 'function' ? b.paths.info() : null;
    if (info && info.paths && info.paths.userData) {
      return { ok: true, source: 'plugin', generatedAt: '', reason: '', paths: { ...info.paths, dshHome: info.paths.dshHome || '' } };
    }
  } catch { /* 桥不可用回落快照 */ }
  return readPaths();
}

/**
 * 全部路由（handshake 单独处理，因为它在鉴权之前）。
 *
 * @returns {Record<string, Function>}
 */
/** 读注册表（给维护端点用；读不到返回 null，端点会明确报错）。 */
export function currentRegistry() {
  try {
    const b = globalThis[Symbol.for('bnnbot.admin.v1')];
    const r = b && b.paths && typeof b.paths.registry === 'function' ? b.paths.registry() : null;
    if (r && typeof r === 'object') return r;
  } catch { /* 桥不可用回落读文件 */ }
  try {
    const snap = currentPaths();
    return JSON.parse(readFileSync(snap.paths.registry, 'utf8'));
  } catch {
    return null;
  }
}

export function allRoutes() {
  return {
    ...dataRoutes({ getPaths: currentPaths }),
    ...pathsRoutes({ getPaths: currentPaths }),
    ...maintenanceRoutes({ getPaths: currentPaths, getRegistry: currentRegistry }),
  };
}

/**
 * 挂载。
 *
 * @param {object} ctx cordis 上下文
 */
export function apply(ctx) {
  if (installed) return;
  installed = true;

  const logger = ctx?.logger ?? console;

  // 令牌注入到 index.html，面板首次加载即可用
  try {
    if (typeof ctx?.on === 'function') {
      ctx.on('webserver/index-inject', (table) => {
        try {
          if (table && typeof table === 'object') table[TOKEN_GLOBAL] = JSON.stringify(settingsToken());
        } catch { /* 注入失败不影响端点 */ }
      });
    }
  } catch { /* 忽略 */ }

  ctx.inject(['webServer'], (webCtx) => {
    if (typeof webCtx?.webServer?.register !== 'function') {
      logger?.warn?.('[bnnbot-ui] webServer 不可用，端点未挂载');
      installed = false;
      return;
    }

    webCtx.effect(() => {
      const offs = [];
      const token = settingsToken();

      offs.push(webCtx.webServer.register({
        kind: 'exact',
        path: '/bnnbot/handshake',
        handler: (req, res) => {
          if (!isLoopback(req?.socket?.remoteAddress)) {
            return sendJson(res, 403, { ok: false, error: '只允许本机访问' });
          }
          if (!isSameOriginPage(req)) {
            return sendJson(res, 403, { ok: false, error: '来源不允许' });
          }
          sendJson(res, 200, { ok: true, token });
        },
      }));

      const routes = { ...allRoutes(), ...tasksRoutes({ logger }), ...pluginsRoutes({}), ...registryPathsRoutes({}), ...statusRoutes({}), ...contentRoutes({}), ...logsRoutes({}), ...selftestRoutes({}), ...modulesRoutes({}), ...modulesAdminRoutes({}) };
      for (const [path, handler] of Object.entries(routes)) {
        offs.push(webCtx.webServer.register({ kind: 'exact', path, handler }));
      }

      logger?.info?.('[bnnbot-ui] 已挂载 ' + (Object.keys(routes).length + 1) + ' 个端点');
      return () => {
        for (const off of offs) {
          try { if (typeof off === 'function') off(); } catch { /* 卸载失败忽略 */ }
        }
      };
    });
  });
}

export default { name, inject, apply };
