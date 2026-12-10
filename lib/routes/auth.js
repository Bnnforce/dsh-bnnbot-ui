/**
 * auth.js — 面板端点的鉴权与响应工具
 *
 * 三条防线（照 dsh-bnnstatus-ui 的实测做法）：
 *   ① 只允许 loopback（127.0.0.1 / ::1）
 *   ② 拒绝跨站页面发起的请求（sec-fetch-site / referer）
 *   ③ 令牌校验（`x-bnnbot-token` 头），令牌存 `~/.dsh/data/dsh-bnnbot-ui/state/token.txt`
 *
 * 令牌本身也能通过 `/bnnbot/handshake` 取（同样只允许 loopback + 同站），
 * 供面板首次加载时握手用。
 *
 * @module dsh-bnnbot-ui/routes/auth
 */

import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';

const TOKEN_SLOT = Symbol.for('dsh-bnnbot-ui.token');
export const TOKEN_GLOBAL = '__DSH_BNNBOT_TOKEN__';
export const TOKEN_HEADER = 'x-bnnbot-token';

/** DSH 主目录。 */
export function dshHome() {
  return String(process.env.DSH_HOME ?? '').trim() || join(homedir(), '.dsh');
}

/** 令牌文件路径。 */
export function tokenFilePath() {
  return join(dshHome(), 'data', 'dsh-bnnbot-ui', 'state', 'token.txt');
}

/**
 * 取（或首次生成）令牌。
 *
 * @returns {string}
 */
export function settingsToken() {
  const cached = globalThis[TOKEN_SLOT];
  if (cached) return cached;

  const p = tokenFilePath();
  try {
    if (existsSync(p)) {
      const t = readFileSync(p, 'utf8').trim();
      if (t) { globalThis[TOKEN_SLOT] = t; return t; }
    }
  } catch { /* 读不到就重新生成 */ }

  const fresh = randomUUID();
  try {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, fresh + '\n', { mode: 0o600 });
  } catch { /* 落盘失败仍返回内存令牌，下次启动会换新的 */ }
  globalThis[TOKEN_SLOT] = fresh;
  return fresh;
}

/** 只允许本机回环地址。 */
export function isLoopback(address) {
  const a = String(address ?? '');
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1' || a === 'localhost';
}

/**
 * 同源页面发起的请求。
 *
 * 规则（顺序很重要）：
 *   ① 浏览器明确标了 sec-fetch-site → 只接受 same-origin / none，其余一律拒。
 *      （旧写法在这里漏了「标了但不是同源」的情况，cross-site 且无 referer 会被放过。）
 *   ② 没标 sec-fetch-site → 看 referer；没有 referer 视为直连（curl/本地面板）放行。
 *   ③ referer 必须是本机回环地址。
 *
 * @param {object} req
 * @returns {boolean}
 */
export function isSameOriginPage(req) {
  const site = String(req?.headers?.['sec-fetch-site'] ?? '').toLowerCase().trim();
  if (site) return site === 'same-origin' || site === 'none';
  const ref = String(req?.headers?.referer ?? '').trim();
  if (!ref) return true;
  return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\//.test(ref);
}

/**
 * 发 JSON。
 *
 * @param {object} res
 * @param {number} code
 * @param {object} body
 */
export function sendJson(res, code, body) {
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

/**
 * 包一层鉴权：失败返回 403，异常返回 ok:false（不 500，面板好显示）。
 *
 * @param {(req:object,res:object)=>any} fn
 * @returns {(req:object,res:object)=>Promise<void>}
 */
export function guarded(fn) {
  return async (req, res) => {
    try {
      if (!isLoopback(req?.socket?.remoteAddress)) {
        return sendJson(res, 403, { ok: false, error: '只允许本机访问' });
      }
      if (!isSameOriginPage(req)) {
        return sendJson(res, 403, { ok: false, error: '来源不允许' });
      }
      const given = String(req?.headers?.[TOKEN_HEADER] ?? '');
      if (given !== settingsToken()) {
        return sendJson(res, 403, { ok: false, error: '缺少有效令牌' });
      }
      await fn(req, res);
    } catch (e) {
      sendJson(res, 200, { ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  };
}

/**
 * 读 JSON body（限 4KB，解析失败返回空对象）。
 *
 * 唯一实现：maintenance 与 tasks 都用它，别再各写一份。
 *
 * @param {object} req
 * @returns {Promise<object>}
 */
export function readJsonBody(req) {
  return new Promise((resolve) => {
    let buf = '';
    let size = 0;
    const done = (v) => { try { req.removeListener?.('data', onData); } catch { /* ignore */ } resolve(v); };
    const onData = (c) => {
      size += c.length;
      if (size > 4096) { try { req.destroy?.(); } catch { /* ignore */ } done({}); return; }
      buf += c;
    };
    try {
      req.on('data', onData);
      req.on('end', () => {
        try { resolve(JSON.parse(buf || '{}')); } catch { resolve({}); }
      });
      req.on('error', () => resolve({}));
    } catch {
      resolve({});
    }
  });
}
