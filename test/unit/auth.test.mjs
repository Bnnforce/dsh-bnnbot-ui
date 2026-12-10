import { fakeRes } from '../helpers.mjs';
/**
 * auth.test.mjs — 令牌、来源校验、鉴权包装
 */

import { join } from 'node:path';
import { existsSync, statSync } from 'node:fs';
import { createSuite, makeTempDir } from '../harness.mjs';

const home = makeTempDir('ui-home-');
process.env.DSH_HOME = home;

const auth = await import('../../lib/routes/auth.js');
const {
  settingsToken, tokenFilePath, isLoopback, isSameOriginPage, sendJson, guarded, TOKEN_HEADER,
} = auth;

const s = createSuite('auth');

/** 假 req。 */
function fakeReq(opts) {
  const o = opts || {};
  const headers = Object.assign({ 'sec-fetch-site': 'same-origin' }, o.headers || {});
  if (o.token) headers[TOKEN_HEADER] = o.token;
  return { url: o.url || '/', socket: { remoteAddress: o.addr || '127.0.0.1' }, headers };
}

/** 假 res。 */

await s.t('令牌首次生成并落盘，第二次取值相同', () => {
  const t1 = settingsToken();
  s.ok(typeof t1 === 'string' && t1.length >= 32, '长度');
  s.eq(settingsToken(), t1, '第二次');
  s.eq(existsSync(tokenFilePath()), true, '落盘');
  const mode = statSync(tokenFilePath()).mode & 0o777;
  s.eq(mode & 0o077, 0, '权限不含组/其他');
});

await s.t('isLoopback 只认本机', () => {
  for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost']) s.eq(isLoopback(a), true, a);
  for (const a of ['10.0.0.2', '192.168.1.5', '', undefined, '::2']) s.eq(isLoopback(a), false, String(a));
});

await s.t('isSameOriginPage 规则', () => {
  s.eq(isSameOriginPage({ headers: { 'sec-fetch-site': 'same-origin' } }), true, 'same-origin');
  s.eq(isSameOriginPage({ headers: { 'sec-fetch-site': 'none' } }), true, 'none');
  s.eq(isSameOriginPage({ headers: { 'sec-fetch-site': 'cross-site' } }), false, 'cross-site');
  s.eq(isSameOriginPage({ headers: {} }), true, '无 referer 无 sec-fetch');
  s.eq(isSameOriginPage({ headers: { referer: 'http://127.0.0.1:4145/x' } }), true, '本机 referer');
  s.eq(isSameOriginPage({ headers: { referer: 'http://evil.example/x' } }), false, '外部 referer');
});

await s.t('sendJson 写状态码与 JSON', () => {
  const res = fakeRes();
  sendJson(res, 200, { ok: true });
  s.eq(res.code, 200, 'code');
  s.eq(res.json, { ok: true }, 'body');
});

await s.t('guarded 拒绝非本机', async () => {
  const res = fakeRes();
  await guarded(async () => { throw new Error('不该执行'); })(fakeReq({ addr: '10.0.0.1', token: settingsToken() }), res);
  s.eq(res.code, 403, 'code');
  s.eq(res.json.error, '只允许本机访问', 'error');
});

await s.t('guarded 拒绝跨站来源', async () => {
  const res = fakeRes();
  await guarded(async () => { throw new Error('不该执行'); })(
    fakeReq({ token: settingsToken(), headers: { 'sec-fetch-site': 'cross-site' } }), res,
  );
  s.eq(res.code, 403, 'code');
  s.eq(res.json.error, '来源不允许', 'error');
});

await s.t('guarded 拒绝无令牌/错令牌', async () => {
  for (const token of ['', 'wrong-token']) {
    const res = fakeRes();
    await guarded(async () => { throw new Error('不该执行'); })(fakeReq({ token }), res);
    s.eq(res.code, 403, 'code ' + JSON.stringify(token));
    s.eq(res.json.error, '缺少有效令牌', 'error');
  }
});

await s.t('guarded 放行正确令牌', async () => {
  const res = fakeRes();
  let hit = 0;
  await guarded(async () => { hit += 1; sendJson(res, 200, { ok: true }); })(fakeReq({ token: settingsToken() }), res);
  s.eq(hit, 1, '进到处理器');
  s.eq(res.json.ok, true, 'body');
});

await s.t('guarded 捕获异常返回 ok:false 而不是 500', async () => {
  const res = fakeRes();
  await guarded(async () => { throw new Error('炸了'); })(fakeReq({ token: settingsToken() }), res);
  s.eq(res.code, 200, 'code');
  s.eq(res.json.ok, false, 'ok');
  s.has(res.json.error, '炸了', 'error');
});

s.done();
