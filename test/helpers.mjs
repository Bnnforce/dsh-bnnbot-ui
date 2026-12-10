/**
 * test/helpers.mjs — 测试共用工具（唯一实现）
 */

/**
 * 假的 res 对象：只实现路由用到的三个成员。
 *
 * @returns {object}
 */
export function fakeRes() {
  return {
    code: 0,
    raw: '',
    writeHead(c) { this.code = c; },
    end(b) { this.raw = String(b || ''); },
    get json() { try { return JSON.parse(this.raw); } catch { return null; } },
  };
}
