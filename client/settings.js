/**
 * dsh-bnnbot-ui（客户端）
 *
 * 在 DSH 设置页新增一页「用户数据」。
 *
 * ⚠️ id 必须**精确等于包名** dsh-bnnbot-ui —— 模块表按包名索引。
 *    （踩过：复制插件后改了包名忘了改 id，症状是端点 200、挂载日志也正常，但设置页就是不出现。）
 *
 * 三页：
 *   [概览] 六类数据的 声明数 / 落地数 / 体积
 *   [内容] 每个 kind 一条，点开看文件内容或目录清单
 *   [路径] 路径表 + 存在性 + 面板级一致性检查
 */
window.__ModuleLoader__.load({
  id: 'dsh-bnnbot-ui',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    // ⚠️ 这里必须与下方实际用到的 hook 一致。少解构一个（曾漏 useRef）
    //    ⇒ Section 渲染时 ReferenceError ⇒ 整个设置页只剩 DSH 自己的外壳（空白）。
    const { useState, useEffect, useCallback, useRef } = React;

    const BASE = '/bnnbot';
    const TOKEN_GLOBAL = '__DSH_BNNBOT_TOKEN__';
    let handshaken = '';

    function injectedToken() {
      try {
        const v = window[TOKEN_GLOBAL];
        return typeof v === 'string' && v ? v : '';
      } catch (e) { return ''; }
    }

    async function ensureToken(force) {
      if (!force && handshaken) return handshaken;
      const inj = injectedToken();
      if (inj && !force) { handshaken = inj; return inj; }
      const r = await fetch(BASE + '/handshake', { headers: { 'sec-fetch-site': 'same-origin' } });
      if (!r.ok) throw new Error('握手失败 HTTP ' + r.status);
      const j = await r.json();
      if (!j || !j.token) throw new Error('握手未返回令牌');
      handshaken = j.token;
      return handshaken;
    }

    const INFLIGHT = new Map();
    const TIMEOUT_MS = 15000;

    /** 统一 GET：15 秒超时 + 同一 URL 的并发请求合并。 */
    async function api(path, params) {
      const qs = params ? '?' + new URLSearchParams(params).toString() : '';
      const key = path + qs;
      if (INFLIGHT.has(key)) return INFLIGHT.get(key);
      const p = (async function () {
        let t = await ensureToken(false);
        let r = await fetch(BASE + path + qs, { headers: { 'x-bnnbot-token': t }, signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (r.status === 403) {
          t = await ensureToken(true);
          r = await fetch(BASE + path + qs, { headers: { 'x-bnnbot-token': t }, signal: AbortSignal.timeout(TIMEOUT_MS) });
        }
        const j = await r.json().catch(function () { return {}; });
        if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
        if (j && j.ok === false) throw new Error(j.error || '接口返回失败');
        return j.data;
      })();
      INFLIGHT.set(key, p);
      try {
        return await p;
      } catch (e) {
        const msg = e && e.name === 'TimeoutError' ? '请求超时（15 秒）' : (e && e.name === 'TypeError' ? '连不上面板服务' : String(e && e.message ? e.message : e));
        throw new Error(msg);
      } finally {
        INFLIGHT.delete(key);
      }
    }

    async function apiPost(path, body) {
      let t = await ensureToken(false);
      let r = await fetch(BASE + path, {
        method: 'POST',
        headers: { 'x-bnnbot-token': t, 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (r.status === 403) {
        t = await ensureToken(true);
        r = await fetch(BASE + path, {
          method: 'POST',
          headers: { 'x-bnnbot-token': t, 'content-type': 'application/json' },
          body: JSON.stringify(body || {}),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      }
      const j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
      if (j && j.ok === false) throw new Error(j.error || '接口返回失败');
      return j;
    }

    function human(n) {
      const v = Number(n) || 0;
      if (v < 1024) return v + 'B';
      if (v < 1024 * 1024) return (v / 1024).toFixed(1) + 'K';
      return (v / 1024 / 1024).toFixed(1) + 'M';
    }

    // ⚠️ 主题无关：DSH 有浅色/深色两套。**不写死背景色**，全部继承 currentColor，
    //    否则深色主题下会变成「白底 + 浅色字」= 看不见（第一次上线就踩到了）。
    const LINE = 'rgba(127,127,127,0.32)';
    const SOFT = 'rgba(127,127,127,0.12)';
    const ACCENT = '#4c7ef3';
    const GREEN = '#1f9d55';
    const RED = '#d9463f';

    const SECTION_CN = { kinds: '内容', configs: '配置', states: '状态', logs: '日志', caches: '缓存' };
    const FORMAT_CN = {
      markdown: 'Markdown', 'md-per-group': '按群 Markdown', 'markdown-per-group': '按群 Markdown',
      'markdown-per-user': '按人 Markdown', json: 'JSON', jsonl: 'JSON 行',
      'json-per-group': '按群 JSON', 'json-per-user': '按人 JSON',
    };
    const SCOPE_CN = { global: '全局', group: '按群', user: '按人' };
    const WRITER_CN = { extension: '扩展包', plugin: '插件', system: '系统', owner: '主人' };
    const ICON_BACK = h('svg', { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: 'M15 5l-7 7 7 7' }));
    const ICON_REFRESH = h('svg', { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: 'M20 12a8 8 0 1 1-2.3-5.7' }), h('path', { d: 'M20 4v5h-5' }));
    const ICON_RIGHT = h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: 'M9 5l7 7-7 7' }));

    const S = {
      wrap: { padding: '8px 16px 32px', fontSize: 13, lineHeight: 1.6, color: 'inherit' },

      // 顶部导航
      header: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0 12px' },
      backBtn: {
        width: 44, height: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: 12, border: '1px solid ' + LINE, background: SOFT, color: 'inherit',
        fontSize: 22, lineHeight: 1, cursor: 'pointer',
      },
      headerMain: { flex: 1, minWidth: 0 },
      headerTitle: { fontSize: 16, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      headerSub: { fontSize: 11, opacity: 0.55, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },

      // 容器
      card: { borderRadius: 14, padding: '14px 14px', marginBottom: 10, background: SOFT },
      row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '2px 0' },
      hint: { opacity: 0.62, fontSize: 12, lineHeight: 1.5 },
      err: { color: RED, fontSize: 12, whiteSpace: 'pre-wrap', lineHeight: 1.5 },
      warn: { color: '#d9a441', fontSize: 12 },
      ok: { color: GREEN, fontSize: 12 },
      mono: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11, wordBreak: 'break-all', opacity: 0.7 },
      badge: { fontSize: 11, padding: '1px 8px', borderRadius: 999, background: SOFT, marginLeft: 6 },

      // 列表
      listRow: {
        display: 'flex', alignItems: 'center', gap: 12, padding: '14px 4px',
        borderBottom: '1px solid ' + LINE, cursor: 'pointer', minHeight: 60, boxSizing: 'border-box',
      },
      listTitle: { fontSize: 14, fontWeight: 600, lineHeight: 1.4 },
      listSub: { fontSize: 11, opacity: 0.55, marginTop: 3, lineHeight: 1.4 },
      arrow: { marginLeft: 'auto', opacity: 0.35, fontSize: 20, paddingLeft: 6 },
      ellipsis: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },

      // 一级卡片
      grid: { display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 12 },
      gridCard: {
        width: 'calc(50% - 6px)', boxSizing: 'border-box', background: SOFT, borderRadius: 16,
        padding: '16px 14px 14px', cursor: 'pointer', minHeight: 112,
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8,
      },
      catIcon: { fontSize: 24, lineHeight: 1 },
      catTitle: { fontSize: 16, fontWeight: 600, lineHeight: 1.3 },
      catDesc: { fontSize: 11, opacity: 0.55, lineHeight: 1.45 },

      // 表单
      input: {
        width: '100%', boxSizing: 'border-box', minHeight: 38, padding: '0 12px', fontSize: 13,
        borderRadius: 10, border: '1px solid ' + LINE, background: SOFT, color: 'inherit',
      },
      textarea: {
        width: '100%', boxSizing: 'border-box', padding: 12, fontSize: 12, lineHeight: 1.6,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        borderRadius: 12, border: '1px solid ' + LINE, background: SOFT, color: 'inherit', resize: 'vertical',
      },
      btn: {
        minHeight: 38, padding: '0 16px', borderRadius: 10, border: '1px solid ' + LINE,
        background: SOFT, color: 'inherit', cursor: 'pointer', fontSize: 13, fontWeight: 500,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      },
      btnDanger: {
        minHeight: 38, padding: '0 16px', borderRadius: 10, cursor: 'pointer', fontSize: 13,
        border: '1px solid ' + RED, background: 'transparent', color: '#e6a0a0',
      },
      tabs: { display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
      tab: {
        padding: '7px 14px', borderRadius: 999, border: '1px solid ' + LINE,
        background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12,
      },
      tabOn: {
        padding: '7px 14px', borderRadius: 999, border: '1px solid ' + ACCENT,
        background: SOFT, color: 'inherit', cursor: 'pointer', fontSize: 12, fontWeight: 600,
      },
      pre: {
        background: SOFT, border: '1px solid ' + LINE, borderRadius: 12, padding: 12,
        fontSize: 11, maxHeight: 300, overflow: 'auto', whiteSpace: 'pre-wrap',
        wordBreak: 'break-all', color: 'inherit', lineHeight: 1.55,
      },
    };
    function Badge(props) {
      const color = props.good ? '#1f9d55' : '#d9463f';
      return h('span', {
        style: Object.assign({}, S.badge, {
          color: color,
          background: props.good ? 'rgba(31,157,85,0.14)' : 'rgba(217,70,63,0.14)',
        }),
      }, props.text);
    }

    function Overview(props) {
      const d = props.data;
      if (!d) return h(Loading, null);
      return h('div', null,
        h('div', { style: Object.assign({}, S.card, { marginBottom: 12 }) },
          h('div', { style: S.listTitle }, '数据根'),
          h('div', { style: Object.assign({}, S.mono, { marginTop: 6 }) }, d.root),
          h('div', { style: Object.assign({}, S.hint, { marginTop: 8 }) }, '登记条目 ' + d.totalEntries + ' 条'),
        ),
        !(d.sections && d.sections.length) ? h('div', { style: S.card }, h('div', { style: S.hint }, '还没有数据分区（注册表为空？）')) : null,
        h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 } },
          (d.sections || []).map(function (sec) {
            return h('div', { key: sec.key, style: S.card },
              h('div', { style: S.listTitle }, sec.label),
              h('div', { style: S.listSub }, sec.present + '/' + sec.declared + ' 条'),
              h('div', { style: S.listSub }, human(sec.bytes)),
            );
          }),
        ),
      );
    }

    function Kinds(props) {
      const [open, setOpen] = useState('');
      const [detail, setDetail] = useState(null);
      const [busy, setBusy] = useState(false);
      const [err, setErr] = useState('');

      const kinds = (props.data && props.data.kinds) || [];

      const doOpen = useCallback(function (id) {
        if (open === id) { setOpen(''); setDetail(null); return; }
        setOpen(id);
        setDetail(null);
        setBusy(true);
        setErr('');
        api('/data/read', { section: 'kinds', id: id })
          .then(function (d) { setDetail(d); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, [open]);

      if (!kinds.length) return h('div', { style: S.hint }, '注册表里没有内容类数据。');

      return h('div', null,
        kinds.map(function (k) {
          return h('div', { key: k.id, style: S.card },
            h('div', { style: S.row },
              h('div', null,
                h('b', null, k.label),
                h(Badge, { good: k.present, text: k.present ? '有数据' : '空' }),
                h('div', { style: S.listSub }, (FORMAT_CN[k.format] || k.format) + ' · ' + (SCOPE_CN[k.scope] || k.scope) + ' · 写入：' + (WRITER_CN[k.writer] || k.writer)),
              ),
              h('button', { style: S.btn, onClick: function () { doOpen(k.id); } }, open === k.id ? '收起' : '查看'),
            ),
            open === k.id && h('div', null,
              busy && h('div', { style: S.hint }, '读取中…'),
              err && h('div', { style: S.err }, err),
              detail && detail.type === 'file' && h('pre', { style: S.pre }, detail.text + (detail.truncated ? '\n…（已截断）' : '')),
              detail && detail.type === 'dir' && h('div', null,
                h('div', { style: S.hint }, detail.files.length + ' 项' + (detail.truncated ? '（已截断）' : '')),
                detail.files.map(function (f) {
                  return h('div', { key: f.name, style: S.row },
                    h('span', { style: S.mono }, f.name + (f.dir ? '/' : '')),
                    h('span', { style: S.hint }, f.dir ? '' : human(f.bytes)),
                  );
                }),
              ),
              detail && detail.type === 'missing' && h('div', { style: S.hint }, '这个目录还没落盘。'),
            ),
          );
        }),
      );
    }

    function Paths(props) {
      const [check, setCheck] = useState(null);
      const [err, setErr] = useState('');
      const d = props.data;

      const runCheck = useCallback(function () {
        setErr('');
        api('/paths/check')
          .then(function (r) { setCheck(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); });
      }, []);

      if (!d) return h(Loading, null);

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', null, '路径来源'),
            h('span', null, d.source === 'snapshot' ? '业务包快照' : '兜底推导'),
          ),
          d.reason ? h('div', { style: S.hint }, d.reason) : null,
          d.generatedAt ? h('div', { style: S.hint }, '快照时间 ' + d.generatedAt) : null,
        ),
        !(d.rows && d.rows.length) ? h('div', { style: S.card }, h('div', { style: S.hint }, '没有可显示的路径')) : null,
        d.rows.map(function (r) {
          return h('div', { key: r.key, style: S.card },
            h('div', { style: S.row },
              h('div', null,
                h('b', null, r.label),
                h(Badge, { good: r.exists, text: r.exists ? '存在' : '不存在' }),
                r.readonly ? h('span', { style: S.badge }, '只读') : null,
              ),
            ),
            h('div', { style: S.mono }, r.value || '（空）'),
          );
        }),
        h('div', { style: Object.assign({}, S.card, { marginTop: 10 }) },
          h('div', { style: S.row },
            h('b', null, '一致性检查'),
            h('button', { style: S.btn, onClick: runCheck }, '开始检查'),
          ),
          h('div', { style: S.hint }, '面板级检查只查「注册表能否解析 / 路径在不在 / content 有无孤儿」；发布门禁用 Bot/scripts/check-paths.mjs。'),
          err ? h('div', { style: S.err }, err) : null,
          check ? h('div', null,
            check.ok ? h('div', { style: S.ok }, '通过：' + check.registered + ' 条登记，' + check.present + ' 条已落盘')
              : h('div', { style: S.err }, '发现 ' + check.errors.length + ' 个问题'),
            check.errors.map(function (e, i) { return h('div', { key: 'e' + i, style: S.err }, '✗ ' + e); }),
            check.warns.slice(0, 20).map(function (w, i) { return h('div', { key: 'w' + i, style: S.hint }, '· ' + w); }),
            check.warns.length > 20 ? h('div', { style: S.hint }, '…还有 ' + (check.warns.length - 20) + ' 条') : null,
          ) : null,
        ),
      );
    }



    function Plugins() {
      const [info, setInfo] = useState(null);
      const [err, setErr] = useState('');
      const [note, setNote] = useState('');
      const [busy, setBusy] = useState(false);
      const [confirmPkg, setConfirmPkg] = useState('');
      const [updating, setUpdating] = useState('');

      const load = useCallback(function (refresh) {
        setErr('');
        setBusy(true);
        api('/plugins' + (refresh ? '?refresh=1' : ''))
          .then(function (r) { setInfo(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      useEffect(function () { load(false); }, [load]);

      const update = function (pkg) {
        setConfirmPkg('');
        setUpdating(pkg);
        setErr('');
        setNote('');
        apiPost('/plugins/update', { pkg: pkg, confirm: true })
          .then(function () {
            setNote('已更新 ' + pkg + '，重启 DSH 后生效');
            return load(true);
          })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setUpdating(''); });
      };

      const items = (info && info.items) || [];
      const installed = items.filter(function (x) { return x.installed; }).length;
      const outdated = items.filter(function (x) { return x.outdated; }).length;

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1, minWidth: 0 } }, '我们的插件'),
            h('button', { style: S.btn, onClick: function () { load(true); } }, busy ? '检测中…' : '检测更新'),
          ),
          h('div', { style: S.listSub }, '已装 ' + installed + ' / ' + items.length + (outdated ? ' · ' + outdated + ' 个可更新' : ' · 全部最新')),
          err ? h('div', { style: Object.assign({}, S.err, { marginTop: 8 }) }, err) : null,
          note ? h('div', { style: Object.assign({}, S.ok, { marginTop: 8 }) }, note) : null,
        ),
        (function () {
          const renderPlugin = function (x) {
            const stateText = !x.installed ? '未安装' : (x.outdated ? '可更新' : '已安装');
            const stateStyle = !x.installed ? S.err : (x.outdated ? S.warn : S.ok);
            const isBusy = updating === x.pkg;
            return h('div', { key: x.pkg, style: S.card },
              h('div', { style: S.row },
                h('b', { style: { flex: 1, minWidth: 0 } }, x.label),
                h('span', { style: stateStyle }, stateText),
              ),
              h('div', { style: S.mono }, x.pkg),
              h('div', { style: S.row },
                h('span', { style: S.hint }, '本地 ' + (x.version ? 'v' + x.version : '—')),
                h('span', { style: S.hint }, '最新 ' + (x.latest ? 'v' + x.latest : '未发布')),
              ),
              h('div', { style: S.listSub }, x.hint),
              x.outdated
                ? h('div', { style: Object.assign({}, S.row, { marginTop: 10, justifyContent: 'flex-start', gap: 8 }) },
                    h('button', {
                      style: S.btn,
                      onClick: function () {
                        if (confirmPkg === x.pkg) update(x.pkg);
                        else setConfirmPkg(x.pkg);
                      },
                    }, isBusy ? '更新中…' : (confirmPkg === x.pkg ? '确认更新到 v' + x.latest : '更新')),
                    confirmPkg === x.pkg ? h('span', { style: S.hint }, '会执行 pnpm add，完成后需重启 DSH') : null,
                  )
                : null,
            );
          };
          const groups = [
            ['可更新', items.filter(function (x) { return x.outdated; })],
            ['已安装', items.filter(function (x) { return x.installed && !x.outdated; })],
            ['未安装', items.filter(function (x) { return !x.installed; })],
          ].filter(function (g) { return g[1].length > 0; });
          return groups.map(function (g) {
            return h('div', { key: g[0] },
              h('div', { style: Object.assign({}, S.hint, { margin: '14px 2px 6px', fontWeight: 600 }) }, g[0] + ' · ' + g[1].length),
              g[1].map(renderPlugin),
            );
          });
        })(),
        !items.length && !busy ? h('div', { style: S.hint }, '读取不到 profile（业务包未启用？）') : null,
      );
    }

    function Tasks() {
      const [state, setState] = useState({ tasks: [], started: null });
      const [err, setErr] = useState('');
      const [note, setNote] = useState({ id: '', text: '' });
      const [busy, setBusy] = useState(false);
      const [busyId, setBusyId] = useState('');
      const [hist, setHist] = useState({});
      const [every, setEvery] = useState({});
      const [openGroups, setOpenGroups] = useState({ '生成类': true, '维护类': true, '其他': true, '扩展包任务': true });
      const [kw, setKw] = useState('');

      const load = useCallback(function () {
        setErr('');
        setBusy(true);
        api('/tasks')
          .then(function (r) { setState(r || { tasks: [], started: null }); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      const post = useCallback(function (body, okText, taskId) {
        setNote({ id: '', text: '' });
        setBusy(true);
        setBusyId(taskId || '');
        apiPost('/tasks', body)
          .then(function () {
            setNote({ id: taskId || '', text: okText || '完成' });
            return load();
          })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); setBusyId(''); });
      }, [load]);

      const showHistory = useCallback(function (id) {
        apiPost('/tasks', { action: 'history', id: id })
          .then(function (r) { setHist(function (p) { const n = Object.assign({}, p); n[id] = (r && r.data && r.data.history) || []; return n; }); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); });
      }, []);

      useEffect(function () { load(); }, [load]);

      // 滚动位置：切视图前记下，回来时恢复（长列表返回不再跳顶）
      useEffect(function () {
        const el = scrollParentOf(rootRef.current);
        const key = viewKey();
        const want = scrollMem.current[key];
        if (el && want != null) {
          const raf = (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : function (f) { return setTimeout(f, 16); });
          raf(function () { el.scrollTop = want; });
        }
        return function () { if (el) scrollMem.current[key] = el.scrollTop; };
      }, [nav, setId]);

      // 返回：优先走浏览器历史（硬件返回键/手势也能逐级后退）
      useEffect(function () {
        const onPop = function () {
          if (setId) { setSetId(null); setSetLabel(''); }
          else if (nav) { setNav(null); }
        };
        window.addEventListener('popstate', onPop);
        return function () { window.removeEventListener('popstate', onPop); };
      }, [nav, setId]);


      const allTasks = state.tasks || [];
      const allExternal = state.external || [];
      const kwLower = String(kw || '').trim().toLowerCase();
      const matchTask = function (t) { return !kwLower || (String(t.label || '') + ' ' + String(t.id || '')).toLowerCase().indexOf(kwLower) >= 0; };
      const matchExt = function (x) { return !kwLower || (String(x.run || '') + ' ' + String(x.id || '')).toLowerCase().indexOf(kwLower) >= 0; };
      const tasks = kwLower ? allTasks.filter(matchTask) : allTasks;
      const external = kwLower ? allExternal.filter(matchExt) : allExternal;
      const started = state.started;
      const mOf = function (ms) { return Math.round(Number(ms) / 60000); };

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', null, '调度器'),
            h('span', { style: started ? S.ok : S.err }, started ? '运行中' : '已停止'),
            h('button', {
              style: S.btn,
              onClick: function () { post({ action: started ? 'stop' : 'start' }, started ? '已停止调度' : '已启动调度'); },
            }, started ? '全部停止' : '全部启动'),
            h('button', { style: S.btn, onClick: load }, '刷新'),
          ),
          h('div', { style: S.listSub }, '插件任务 ' + tasks.length + ' 个' + (external.length ? ' · 扩展包任务 ' + external.length + ' 个（只读）' : '')),
          h('input', {
            style: Object.assign({}, S.input, { marginTop: 10 }),
            placeholder: '搜索任务…',
            value: kw,
            onChange: function (e) { setKw(e.target.value); },
          }),
          h('div', { style: S.hint }, '插件内部调度，不依赖 qqbot。停止只影响定时执行，不影响手动「立即执行」。'),
          err ? h('div', { style: S.err }, err) : null,
          note.id === '' && note.text ? h('div', { style: S.ok }, note.text) : null,
          busy && !busyId ? h('div', { style: S.hint }, '处理中…') : null,
        ),
        (function () {
          const renderTask = function (t) {
            const rows = hist[t.id] || [];
            const val = every[t.id] !== undefined ? every[t.id] : String(mOf(t.everyMs));
            return h('div', { key: t.id, style: S.card },
              h('div', { style: S.row },
                h('b', { style: { flex: 1, minWidth: 0 } }, t.label),
                h(StatusBadge, { on: t.enabled }),
                t.running ? h('span', { style: S.ok }, '正在跑') : null,
              ),
              h('div', { style: S.listSub },
                (t.lastRunAt ? '上次：' + new Date(t.lastRunAt).toLocaleString() + '（' + (t.lastResult || '-') + '）' : '还没跑过')
                + (t.lastDetail ? ' · ' + t.lastDetail : '')),
              busyId === t.id ? h('div', { style: Object.assign({}, S.hint, { marginTop: 6 }) }, '执行中…')
                : (note.id === t.id && note.text ? h('div', { style: Object.assign({}, S.ok, { marginTop: 6 }) }, note.text) : null),
              h('div', { style: Object.assign({}, S.row, { marginTop: 8 }) },
                h('span', { style: S.hint }, '周期（分钟）'),
                h('input', {
                  style: Object.assign({}, S.input, { flex: 1, width: 'auto' }), value: val,
                  onChange: function (e) { const v = e.target.value; setEvery(function (p) { const n = Object.assign({}, p); n[t.id] = v; return n; }); },
                }),
                h('button', { style: S.btn, onClick: function () { post({ action: 'configure', id: t.id, every_ms: Math.round(Number(val) * 60000) }, '周期已更新', t.id); } }, '保存'),
              ),
              h('div', { style: Object.assign({}, S.row, { marginTop: 8 }) },
                h('button', { style: S.btn, onClick: function () { post({ action: 'run', id: t.id }, '已执行 ' + t.label, t.id); } }, '立即执行'),
                h('button', { style: S.btn, onClick: function () { showHistory(t.id); } }, '历史'),
                h('button', { style: S.btn, onClick: function () { post({ action: 'configure', id: t.id, enabled: !t.enabled }, t.enabled ? '已停用' : '已启用', t.id); } }, t.enabled ? '停用' : '启用'),
              ),
              rows.length ? h('div', { style: Object.assign({}, S.card, { marginTop: 8 }) },
                rows.map(function (x, i) {
                  return h('div', { key: i, style: S.row },
                    h('span', { style: S.mono }, new Date(x.at).toLocaleString()),
                    h('span', { style: x.ok ? S.ok : S.err }, x.ok ? 'ok' : 'fail'),
                    h('span', { style: S.hint }, (x.detail || '') + (x.ms ? '（' + x.ms + 'ms）' : '')),
                  );
                }),
              ) : null,
            );
          };
          const GEN = ['chronicle', 'diary', 'life'];
          const MAINT = ['memory_gc', 'storage_scan'];
          const groups = [
            ['生成类', tasks.filter(function (t) { return GEN.indexOf(t.id) >= 0; })],
            ['维护类', tasks.filter(function (t) { return MAINT.indexOf(t.id) >= 0; })],
            ['其他', tasks.filter(function (t) { return GEN.indexOf(t.id) < 0 && MAINT.indexOf(t.id) < 0; })],
          ].filter(function (g) { return g[1].length > 0; });
          const extGroup = external.length
            ? h('div', { key: 'ext' },
                h('div', {
                  style: Object.assign({}, S.listRow, { paddingTop: 12 }),
                  onClick: function () { setOpenGroups(function (p) { const n = Object.assign({}, p); n['扩展包任务'] = !(p['扩展包任务'] === true); return n; }); },
                },
                  h('div', { style: { flex: 1, minWidth: 0 } },
                    h('div', { style: S.listTitle }, '扩展包任务'),
                    h('div', { style: S.listSub }, external.length + ' 个 · 启用 ' + external.filter(function (x) { return x.enabled; }).length + ' · 由 qqbot 调度'),
                  ),
                  h('span', { style: Object.assign({}, S.hint, { paddingRight: 4 }) }, openGroups['扩展包任务'] === true ? '收起' : '展开'),
                ),
                openGroups['扩展包任务'] === true
                  ? external.map(function (x) {
                      return h('div', { key: x.id, style: Object.assign({}, S.card, { padding: '10px 12px' }) },
                        h('div', { style: S.row },
                          h('b', { style: { flex: 1, minWidth: 0 } }, x.run || x.id),
                          h(StatusBadge, { on: x.enabled }),
                          h('button', {
                            style: S.btn,
                            onClick: function () {
                              apiPost('/tasks', { action: 'external-toggle', id: x.id, enabled: !x.enabled })
                                .then(function () { setNote({ id: x.id, text: (x.enabled ? '已停用 ' : '已启用 ') + (x.run || x.id) + '（下次调度生效）' }); return load(); })
                                .catch(function (e) { setErr(String(e && e.message ? e.message : e)); });
                            },
                          }, x.enabled ? '停用' : '启用'),
                        ),
                        h('div', { style: S.listSub }, x.id + ' · 周期 ' + Math.round(x.everyMs / 60000) + ' 分钟'),
                        x.note ? h('div', { style: S.listSub }, x.note) : null,
                        note.id === x.id && note.text ? h('div', { style: Object.assign({}, S.ok, { marginTop: 6 }) }, note.text) : null,
                      );
                    })
                  : null,
              )
            : null;
          return [extGroup].concat(groups.map(function (g) {
            const open = openGroups[g[0]] === true;
            return h('div', { key: g[0] },
              h('div', {
                style: Object.assign({}, S.listRow, { paddingTop: 12 }),
                onClick: function () { setOpenGroups(function (p) { const n = Object.assign({}, p); n[g[0]] = !open; return n; }); },
              },
                h('div', { style: { flex: 1, minWidth: 0 } },
                  h('div', { style: S.listTitle }, g[0]),
                  h('div', { style: S.listSub }, g[1].length + ' 个 · 启用 ' + g[1].filter(function (t) { return t.enabled; }).length),
                ),
                h('span', { style: Object.assign({}, S.hint, { paddingRight: 4 }) }, open ? '收起' : '展开'),
              ),
              open ? g[1].map(renderTask) : null,
            );
          }));
        })(),
        tasks.length === 0 ? h(EmptyState, { text: '没有任务（业务插件未启用？）' }) : null,
      );
    }

    function Maintenance() {
      const [plan, setPlan] = useState(null);
      const [result, setResult] = useState(null);
      const [err, setErr] = useState('');
      const [note, setNote] = useState('');
      const [busy, setBusy] = useState(false);
      const [confirm, setConfirm] = useState(false);

      const load = useCallback(function () {
        setErr('');
        setNote('');
        setResult(null);
        setConfirm(false);
        setBusy(true);
        api('/data/maintenance')
          .then(function (r) {
            setPlan(r);
            setNote(r && r.expiredFiles > 0
              ? '扫描完成：' + r.scanned + ' 个文件，其中 ' + r.expiredFiles + ' 个已过期'
              : '扫描完成：' + ((r && r.scanned) || 0) + ' 个文件，没有过期文件');
          })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      const apply = useCallback(function () {
        setErr('');
        setNote('');
        setBusy(true);
        apiPost('/data/maintenance', { apply: true })
          .then(function (r) { setResult(r && r.data ? r.data : r); setPlan(null); setConfirm(false); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      useEffect(function () { load(); }, [load]);

      const items = (plan && plan.items) || [];
      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1, minWidth: 0 } }, '保留期清理'),
            h('button', { style: S.btn, onClick: load }, busy ? '扫描中…' : (plan ? '重新扫描' : '开始扫描')),
          ),
          h('div', { style: S.listSub }, '按注册表的 retentionDays 找过期文件；清理是移到 archive/trash，不是删除，可恢复。'),
          note ? h('div', { style: Object.assign({}, S.ok, { marginTop: 10 }) }, note) : null,
          err ? h('div', { style: Object.assign({}, S.err, { marginTop: 10 }) }, '出错了：' + err) : null,
          busy ? h('div', { style: Object.assign({}, S.hint, { marginTop: 10 }) }, '正在扫描…') : null,
        ),
        result ? h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1 } }, '清理完成'),
            h('span', { style: S.ok }, '移动 ' + result.moved + ' 个 · ' + human(result.movedBytes) + ''),
          ),
          h('div', { style: S.listSub }, '移到：' + (result.trashDir || '（无）')),
          h('div', { style: S.hint }, '需要恢复时从上面目录把文件拷回原位置。'),
        ) : null,
        items.length ? h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1 } }, '过期项'),
            h('span', { style: S.warn }, items.length + ' 项 / 过期 ' + plan.expiredFiles + ' 个'),
          ),
          items.map(function (x) {
            return h('div', { key: x.section + x.id, style: S.row },
              h('span', { style: S.listSub }, (SECTION_CN[x.section] || x.section) + ' · ' + x.id + '（保留 ' + x.days + ' 天）'),
              h('span', { style: S.hint }, x.expired + ' / ' + x.files),
            );
          }),
          h('div', { style: Object.assign({}, S.row, { marginTop: 12, justifyContent: 'flex-start', gap: 10 }) },
            confirm
              ? h('button', { style: S.btnDanger, onClick: apply }, '确认，移动这 ' + plan.expiredFiles + ' 个文件')
              : h('button', { style: S.btn, onClick: function () { setConfirm(true); } }, '清理这 ' + plan.expiredFiles + ' 个文件'),
            confirm ? h('span', { style: S.hint }, '再点一次才执行（可恢复）') : null,
          ),
        ) : null,
        plan && plan.expiredFiles === 0 ? h('div', { style: S.card },
          h('div', { style: S.ok }, '没有过期文件，无需清理'),
          h('div', { style: S.listSub }, '扫描范围：' + plan.scanned + ' 个文件 / ' + human(plan.totalBytes)),
        ) : null,
      );
    }

    // ── 三级信息架构 ──
    // 回落用（业务插件不在时）：结构与 /modules 返回一致
    const FALLBACK_CATS = [
      { id: 'memory', label: '记忆', desc: '她记得的人和事', icon: '🧠', modules: [
        { id: 'memory', label: '群记忆', icon: '🧠', kind: 'memory' },
        { id: 'people', label: '群友小传', icon: '👤', kind: 'people' },
        { id: 'taste', label: '人生清单', icon: '🎵', kind: 'taste' },
        { id: 'slang', label: '黑话本', icon: '💬', kind: 'slang' },
      ] },
      { id: 'story', label: '群史', desc: '群里的日子', icon: '📜', modules: [
        { id: 'chronicle', label: '群史', icon: '📜', kind: 'chronicle' },
        { id: 'diary', label: '日记', icon: '📔', kind: 'diary' },
        { id: 'history', label: '消息存档', icon: '🗂', kind: 'history' },
        { id: 'life', label: '生活流', icon: '☀️', kind: 'life' },
        { id: 'roam', label: '逛逛历史', icon: '🌐', kind: 'roam' },
      ] },
      { id: 'people', label: '人物', desc: '成员、关系与玩笑', icon: '👥', modules: [
        { id: 'members', label: '成员台账', icon: '👥', kind: 'members' },
        { id: 'relationsScores', label: '关系分', icon: '💞', kind: 'relationsScores' },
        { id: 'relationsPairing', label: '结缘', icon: '🎲', kind: 'relationsPairing' },
        { id: 'birthday', label: '生日档', icon: '🎂', kind: 'birthday' },
        { id: 'mood', label: '情绪', icon: '🌡', kind: 'mood' },
      ] },
      { id: 'play', label: '积分与玩法', desc: '钱和游戏', icon: '🎮', modules: [
        { id: 'points', label: '积分账本', icon: '💰', kind: 'points' },
      ] },
      { id: 'system', label: '系统', desc: '任务、路径、诊断', icon: '⚙️', modules: [] },
    ];

    // ── 五大类（2026-12-11 主人定：数据类不再分散）──
    const NAV5 = [
      { id: 'data', label: 'Bot 数据', icon: '📦', desc: '所有数据类：记忆 / 群史 / 人物 / 积分' },
      { id: 'modules', label: '扩展模块', icon: '🧩', desc: '内置模块 / 官方玩法 / 外部模块 / 插件' },
      { id: 'config', label: 'Bot 配置', icon: '⚙️', desc: '路径与运行参数' },
      { id: 'status', label: '总状态', icon: '📊', desc: '运行概览与体检' },
      { id: 'maint', label: '系统维护', icon: '🔧', desc: '任务 / 日志 / 自检 / 清理' },
    ];

    /** 页内二级 Tab。 */
    function Tabs(props) {
      const items = props.items || [];
      const cur = props.value;
      return h('div', { style: S.tabs },
        items.map(function (it) {
          const on = it[0] === cur;
          return h('button', {
            key: it[0],
            style: Object.assign({}, S.btn, on ? { background: 'var(--dsh-accent, #4a7dcf)', color: '#fff', borderColor: 'transparent' } : null),
            onClick: function () { props.onChange(it[0]); },
          }, it[1]);
        }),
      );
    }

    const SYSTEM_SCREENS = [
      ['overview', '概览与体检'],
      ['tasks', '任务中心'],
      ['paths', '路径管理'],
      ['plugins', '插件'],
      ['modules', '模块'],
      ['maintenance', '维护清理'],
      ['logs', '日志'],
      ['selftest', '自测'],
    ];

    const KIND_ICON = {
      memory: '🧠', people: '👤', taste: '🎵', slang: '💬',
      chronicle: '📜', diary: '📔', history: '🗂', life: '☀️', roam: '🌐',
      members: '👥', relationsScores: '💞', relationsPairing: '🎲', birthday: '🎂', mood: '🌡',
      points: '💰',
    };
    const CAT_ICON = { memory: '🧠', story: '📜', people: '👥', play: '🎮', system: '⚙️' };

    /** 统一的三种状态：加载中 / 空 / 错误（可重试）。 */
    function Loading(props) {
      return h('div', { style: Object.assign({}, S.hint, { padding: '20px 4px', textAlign: 'center' }) }, props && props.text ? props.text : '加载中…');
    }

    function EmptyState(props) {
      return h('div', { style: S.card }, h('div', { style: Object.assign({}, S.hint, { padding: '16px 4px', textAlign: 'center' }) }, props && props.text ? props.text : '这里是空的'));
    }

    function ErrorBox(props) {
      return h('div', { style: S.card },
        h('div', { style: S.err }, '出错了：' + (props && props.error ? props.error : '未知错误')),
        props && props.onRetry ? h('button', { style: Object.assign({}, S.btn, { marginTop: 10 }), onClick: props.onRetry }, '重试') : null,
      );
    }

    function Notice(props) {
      if (!props || !props.text) return null;
      const st = props.kind === 'error' ? S.err : (props.kind === 'warn' ? S.warn : S.ok);
      return h('div', { style: Object.assign({}, st, { marginTop: 10 }) }, props.text);
    }

    /** 启用状态徽章（绿=已启用，灰=已停用）。 */
    function StatusBadge(props) {
      const on = props.on === true;
      return h('span', {
        style: {
          fontSize: 11, padding: '2px 9px', borderRadius: 999, flexShrink: 0,
          color: on ? GREEN : '#9a9a9a',
          background: on ? 'rgba(80,200,120,0.14)' : 'rgba(255,255,255,0.07)',
        },
      }, on ? '已启用' : '已停用');
    }

    function HomeStatus(props) {
      const [st, setSt] = useState(null);
      const [err, setErr] = useState('');

      const load = useCallback(function () {
        setErr('');
        Promise.all([api('/tasks'), api('/plugins'), api('/diagnose'), api('/data/list')])
          .then(function (rs) { setSt({ tasks: rs[0], plugins: rs[1], diag: rs[2], data: rs[3] }); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); });
      }, []);

      useEffect(function () { load(); }, [load]);

      if (err) return h('div', { style: S.card }, h('div', { style: S.err }, '状态读取失败：' + err), h('button', { style: S.btn, onClick: load }, '重试'));
      if (!st) return h('div', { style: Object.assign({}, S.card, { display: 'flex', gap: 8, alignItems: 'center' }) }, h('span', { style: S.hint }, '读取状态…'));

      const tasks = (st.tasks && st.tasks.tasks) || [];
      const started = st.tasks && st.tasks.started;
      const plugins = (st.plugins && st.plugins.items) || [];
      const installed = plugins.filter(function (x) { return x.installed; }).length;
      const outdated = plugins.filter(function (x) { return x.outdated; }).length;
      const diag = (st.diag && st.diag.items) || [];
      const bad = diag.filter(function (x) { return !x.ok; });
      const sections = (st.data && st.data.sections) || [];
      const regTotal = (st.data && st.data.totalEntries) || 0;
      const regMissing = sections.reduce(function (n, x) { return n + Math.max(0, (x.declared || 0) - (x.present || 0)); }, 0);

      const cards = [
        {
          id: 'tasks', title: '任务', value: started ? '运行中' : '已停止',
          sub: tasks.length + ' 个任务', good: started === true, sys: 'tasks',
        },
        {
          id: 'plugins', title: '插件', value: installed + '/' + plugins.length,
          sub: outdated ? (outdated + ' 个可更新') : '全部最新', good: outdated === 0, sys: 'plugins',
        },
        {
          id: 'registry', title: '注册', value: regTotal + ' 条',
          sub: regMissing ? (regMissing + ' 条未落盘') : '全部落盘', good: regMissing === 0, sys: 'paths',
        },
        {
          id: 'health', title: '体检', value: bad.length ? (bad.length + ' 项异常') : '全部通过',
          sub: diag.length + ' 项检查', good: bad.length === 0, sys: 'overview',
        },
      ];

      return h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 } },
        cards.map(function (c) {
          return h('div', { key: c.id, style: Object.assign({}, S.card, { marginBottom: 0, cursor: 'pointer' }), onClick: function () { props.onJump(c.sys); } },
            h('div', { style: Object.assign({}, S.hint, { marginBottom: 4 }) }, c.title),
            h('div', { style: { fontSize: 16, fontWeight: 600, color: c.good ? GREEN : RED } }, c.value),
            h('div', { style: S.listSub }, c.sub),
          );
        }),
      );
    }

    // ── 五大类首页 ──
    // ── 3. Bot 配置：路径 + 运行参数 ──
    function BotConfigView(props) {
      const [tab, setTab] = useState('paths');
      return h('div', null,
        h(Tabs, { value: tab, onChange: setTab, items: [['paths', '路径'], ['runtime', '运行参数']] }),
        tab === 'paths'
          ? h('div', null, h(Paths, { data: props.paths }), h(RegistryPaths, null))
          : h(RuntimeConfig, { info: props.pathInfo, managed: props.managed }),
      );
    }

    /** 运行参数只读展示（改配置走 DSH 设置，面板不做写入口）。 */
    function RuntimeConfig(props) {
      const pi = props.info || {};
      const mi = props.managed || {};
      const rows = [
        ['数据根', pi.root],
        ['工作区', pi.workspace],
        ['Bot 目录', pi.bot],
        ['读优先', pi.readPrefer === 'legacy' ? '旧路径' : '新路径'],
        ['模块系统', mi.modulesEnabled ? '已开启' : '未开启'],
        ['外部模块目录', mi.root],
        ['数据注册表', pi.registry],
        ['快照', pi.snapshot],
      ];
      return h('div', { style: S.card },
        rows.map(function (r, i) {
          return h('div', { key: i, style: { marginBottom: 10 } },
            h('div', { style: Object.assign({}, S.hint, { marginBottom: 2 }) }, r[0]),
            h('div', { style: S.mono }, String(r[1] === undefined || r[1] === null || r[1] === '' ? '—' : r[1])),
          );
        }),
        h('div', { style: Object.assign({}, S.hint, { marginTop: 8 }) }, '改配置请到 DSH 设置；这里只读，避免两处写冲突。'),
      );
    }

    // ── 4. 总状态 ──
    function BotStatusView(props) {
      return h('div', null,
        h(HomeStatus, { onJump: function () {} }),
        h(Overview, { data: props.data }),
        h(Health, null),
      );
    }

    // ── 5. 系统维护 ──
    function BotMaintView() {
      const [tab, setTab] = useState('tasks');
      return h('div', null,
        h(Tabs, {
          value: tab, onChange: setTab,
          items: [['tasks', '任务'], ['logs', '日志'], ['test', '自检'], ['clean', '数据清理'], ['plugins', '插件']],
        }),
        tab === 'tasks' ? h(Tasks, null)
          : tab === 'logs' ? h(LogsView, null)
            : tab === 'test' ? h(SelftestView, null)
              : tab === 'clean' ? h(Maintenance, null)
                : h(Plugins, null),
      );
    }

    // ── 2. 扩展模块 ──
    function BotModulesView() {
      const [tab, setTab] = useState('manage');
      return h('div', null,
        h(Tabs, { value: tab, onChange: setTab, items: [['manage', '模块'], ['plugins', '插件更新']] }),
        tab === 'manage' ? h(ModulesView, null) : h(Plugins, null),
      );
    }

    function NavHome(props) {
      return h('div', null,
        (props.nav || []).map(function (n) {
          return h('div', {
            key: n.id,
            style: Object.assign({}, S.card, { cursor: 'pointer' }),
            onClick: function () { props.onOpen(n.id); },
          },
            h('div', { style: S.row },
              h('span', { style: { fontSize: 20, marginRight: 10 } }, n.icon),
              h('b', { style: { flex: 1, minWidth: 0 } }, n.label),
            ),
            h('div', { style: Object.assign({}, S.listSub, { marginTop: 6 }) }, n.desc),
          );
        }),
      );
    }

    // ── 1. Bot 数据：所有数据类平铺（按类别分组，但只有这一层入口）──
    function BotDataView(props) {
      const [q, setQ] = useState('');
      const cats = props.categories || [];
      const all = [];
      cats.forEach(function (c) {
        (c.modules || []).forEach(function (m) { all.push(Object.assign({ catLabel: c.label, catIcon: c.icon }, m)); });
      });
      const kw = q.trim().toLowerCase();
      const shown = kw ? all.filter(function (m) { return (m.label + ' ' + m.id + ' ' + (m.desc || '')).toLowerCase().includes(kw); }) : all;

      const byCat = {};
      shown.forEach(function (m) { (byCat[m.catLabel] = byCat[m.catLabel] || []).push(m); });

      return h('div', null,
        h('div', { style: S.card },
          h('input', {
            style: S.input,
            placeholder: '搜数据类（' + all.length + ' 个）',
            value: q,
            onInput: function (e) { setQ(e.target.value); },
          }),
        ),
        Object.keys(byCat).map(function (label) {
          const list = byCat[label];
          return h('div', { key: label },
            h('div', { style: Object.assign({}, S.hint, { margin: '14px 2px 6px', fontWeight: 600 }) },
              (list[0] && list[0].catIcon ? list[0].catIcon + ' ' : '') + label + ' · ' + list.length),
            list.map(function (m) {
              return h('div', {
                key: m.id,
                style: Object.assign({}, S.card, { cursor: 'pointer' }),
                onClick: function () { props.onOpen(m.kind, m.label); },
              },
                h('div', { style: S.row },
                  h('span', { style: { marginRight: 8 } }, m.icon || '•'),
                  h('b', { style: { flex: 1, minWidth: 0 } }, m.label),
                  m.kind ? h('span', { style: S.listSub }, m.kind) : null,
                ),
                m.desc ? h('div', { style: Object.assign({}, S.hint, { marginTop: 4 }) }, m.desc) : null,
              );
            }),
          );
        }),
        shown.length === 0 ? h(EmptyState, { text: '没有匹配的数据类' }) : null,
      );
    }

    function CatHome(props) {
      const cats = props.cats && props.cats.length ? props.cats : FALLBACK_CATS;
      return h('div', null,
        h(HomeStatus, { onJump: props.onJump }),
        h('div', { style: Object.assign({}, S.hint, { margin: '2px 2px 10px' }) }, '内容入口'),
        h('div', { style: S.grid },
          cats.map(function (c) {
            return h('div', { key: c.id, style: S.gridCard, onClick: function () { props.onOpen(c); } },
              h('div', { style: S.catIcon }, c.icon || CAT_ICON[c.id] || '·'),
              h('div', null,
                h('div', { style: S.catTitle }, c.label),
                h('div', { style: S.catDesc }, c.desc),
              ),
            );
          }),
        ),
      );
    }

    /** 文件名太长 → 友好显示（openid 前 8 位、超长截断）。 */
    function prettyKey(key) {
      const k = String(key || '');
      const base = k.split('/').pop() || k;
      if (/^[0-9A-F]{24,}\.md$/i.test(base)) return base.slice(0, 8) + '…';
      if (base.length > 18) return base.slice(0, 18) + '…';
      return base;
    }

    function DataSetList(props) {
      const cat = props.cat;
      const list = (cat && cat.modules) || [];
      if (!cat || !list.length) return h(EmptyState, { text: '这个分类没有子项' });
      return h('div', null,
        h('div', { style: S.card },
          h('b', null, cat.label),
          h('div', { style: S.hint }, '选一个数据集（共 ' + list.length + ' 个）'),
        ),
        list.map(function (m) {
          const openable = Boolean(m.kind);
          return h('div', {
            key: m.id,
            style: Object.assign({}, S.listRow, openable ? { cursor: 'pointer' } : { opacity: 0.5 }),
            onClick: openable ? function () { props.onOpen(m.kind, m.label); } : null,
          },
            h('div', { style: { fontSize: 20, width: 26, textAlign: 'center', flexShrink: 0 } }, m.icon || KIND_ICON[m.kind] || '·'),
            h('div', { style: { flex: 1, minWidth: 0 } },
              h('div', { style: S.listTitle }, m.label),
              h('div', { style: S.listSub }, m.desc || m.kind || m.id),
            ),
            h('div', { style: S.arrow }, ICON_RIGHT),
          );
        }),
      );
    }

    function ContentBrowser(props) {
      const [list, setList] = useState(null);
      const [err, setErr] = useState('');
      const [entry, setEntry] = useState(null);
      const [text, setText] = useState('');
      const [note, setNote] = useState('');
      const [busy, setBusy] = useState(false);
      const [confirmDel, setConfirmDel] = useState(false);
      const [searchText, setSearchText] = useState('');
      const [showCount, setShowCount] = useState(30);

      const load = useCallback(function () {
        setErr('');
        setBusy(true);
        api('/content/list?kind=' + encodeURIComponent(props.kind))
          .then(function (r) { setList(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, [props.kind]);

      useEffect(function () { load(); }, [load]);

      const open = function (key) {
        setNote('');
        setErr('');
        api('/content/read?kind=' + encodeURIComponent(props.kind) + '&key=' + encodeURIComponent(key))
          .then(function (r) { setEntry({ key: key, writable: r.writable }); setText(r.text || ''); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); });
      };

      const save = function () {
        if (!entry) return;
        setBusy(true); setNote(''); setErr('');
        apiPost('/content/write', { kind: props.kind, key: entry.key, text: text })
          .then(function () { setNote('已保存（旧内容在 archive/bak）'); return load(); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      };

      const del = function () {
        if (!entry) return;
        if (!confirmDel) { setConfirmDel(true); setNote('再点一次确认删除（会移进归档，可恢复）'); return; }
        setBusy(true); setConfirmDel(false);
        apiPost('/content/remove', { kind: props.kind, key: entry.key, confirm: true })
          .then(function () { setEntry(null); setNote('已删除，可在归档恢复'); return load(); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      };

      if (entry) {
        return h('div', null,
          h('div', { style: S.card },
            h('div', { style: S.row },
              h('b', { style: { flex: 1, minWidth: 0 } }, props.label + ' › ' + prettyKey(entry.key)),
              h('button', { style: S.btn, onClick: function () { setEntry(null); setConfirmDel(false); setNote(''); } }, '返回'),
            ),
            err ? h('div', { style: S.err }, err) : null,
            note ? h('div', { style: S.ok }, note) : null,
          ),
          h('div', { style: S.card },
            h('textarea', {
              rows: 14,
              style: Object.assign({}, S.textarea, { minHeight: 280 }),
              value: text,
              onChange: function (e) { setText(e.target.value); },
            }),
          ),
          h('div', {
            style: {
              position: 'sticky', bottom: 0, zIndex: 3, display: 'flex', gap: 10,
              padding: '12px 0', marginTop: 4, background: SOFT,
              backdropFilter: 'blur(6px)',
            },
          },
            h('button', { style: Object.assign({}, S.btn, { flex: 1 }), onClick: save }, busy ? '保存中…' : '保存'),
            entry.writable
              ? h('button', { style: Object.assign({}, S.btnDanger, { minWidth: 96 }), onClick: del }, confirmDel ? '确认删除' : '删除')
              : h('span', { style: S.hint }, '系统生成，只读'),
          ),
        );
      }

      const entries = (list && list.entries) || [];
      const kw = String(searchText || '').trim().toLowerCase();
      const filtered = kw ? entries.filter(function (e) { return String(e.key).toLowerCase().indexOf(kw) >= 0; }) : entries;
      const shownList = filtered.slice(0, showCount);
      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1, minWidth: 0 } }, props.label),
            h('button', { style: S.btn, onClick: load }, '刷新'),
          ),
          h('div', { style: S.listSub }, '数据集 ' + props.kind + ' · ' + (list && list.writable ? '可编辑' : '只读') + ' · ' + entries.length + ' 条'),
          h('input', {
            style: Object.assign({}, S.input, { marginTop: 10 }),
            placeholder: '搜索条目…',
            value: searchText,
            onChange: function (e) { setSearchText(e.target.value); setShowCount(30); },
          }),
          err ? h('div', { style: Object.assign({}, S.err, { marginTop: 8 }) }, err) : null,
          note ? h('div', { style: Object.assign({}, S.ok, { marginTop: 8 }) }, note) : null,
        ),
        !list && !busy ? h(Loading, null) : null,
        list && entries.length === 0 ? h(EmptyState, { text: '这个数据集还是空的' }) : null,
        list && entries.length > 0 && filtered.length === 0 ? h(EmptyState, { text: '没有匹配「' + searchText + '」的条目' }) : null,
        shownList.map(function (e) {
          return h('div', { key: e.key, style: S.listRow, onClick: function () { open(e.key); } },
            h('div', { style: { flex: 1, minWidth: 0 } },
              h('div', { style: S.listTitle }, prettyKey(e.key)),
              h('div', { style: S.listSub }, (String(e.key).split('.').pop() || '').toUpperCase() + ' · ' + Math.round(e.bytes / 1024) + ' KB · ' + new Date(e.updatedAt).toLocaleString()),
            ),
            h('div', { style: S.arrow }, ICON_RIGHT),
          );
        }),
        filtered.length > showCount
          ? h('div', { style: Object.assign({}, S.listRow, { justifyContent: 'center', borderBottom: 'none' }), onClick: function () { setShowCount(showCount + 50); } },
              h('span', { style: S.hint }, '显示更多（还有 ' + (filtered.length - showCount) + ' 条）'),
            )
          : null,
      );
    }

    function LogsView() {
      const [list, setList] = useState(null);
      const [pick, setPick] = useState(null);
      const [text, setText] = useState('');
      const [err, setErr] = useState('');

      const load = useCallback(function () {
        setErr('');
        api('/logs/list')
          .then(function (r) { setList(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); });
      }, []);
      useEffect(function () { load(); }, [load]);

      const open = function (name) {
        setErr('');
        api('/logs/read?name=' + encodeURIComponent(name) + '&lines=200')
          .then(function (r) { setPick(name); setText(r.text || ''); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); });
      };

      if (pick) {
        return h('div', null,
          h('div', { style: S.card },
            h('div', { style: S.row }, h('b', null, pick), h('button', { style: S.btn, onClick: function () { setPick(null); } }, '返回')),
          ),
          err ? h('div', { style: S.err }, err) : null,
          h('pre', { style: Object.assign({}, S.card, { whiteSpace: 'pre-wrap', fontSize: 11, overflowX: 'auto' }) }, text),
        );
      }
      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row }, h('b', null, '日志'), h('button', { style: S.btn, onClick: load }, '刷新')),
          h('div', { style: S.hint }, '尾部最多 200 行；只读。'),
          err ? h('div', { style: S.err }, err) : null,
        ),
        !list ? h(Loading, null) : null,
        list && (list.items || []).length === 0 ? h('div', { style: S.card }, h('div', { style: S.hint }, '还没有日志文件')) : null,
        (list ? list.items : []).map(function (x) {
          return h('div', { key: x.name, style: Object.assign({}, S.card, { cursor: 'pointer' }), onClick: function () { open(x.name); } },
            h('div', { style: S.row }, h('b', null, x.name), h('span', { style: S.hint }, Math.round(x.bytes / 1024) + ' KB · ' + new Date(x.updatedAt).toLocaleString())),
          );
        }),
      );
    }

    function SelftestView() {
      const [res, setRes] = useState(null);
      const [err, setErr] = useState('');
      const [busy, setBusy] = useState('');

      const run = function (kind) {
        setBusy(kind);
        setErr('');
        setRes(null);
        const url = kind === 'regression' ? '/regression' : '/selftest';
        apiPost(url)
          .then(function (r) { setRes(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(''); });
      };

      const body = res && res.data ? res.data : null;
      const groups = (body && body.groups) || null;
      const items = (body && body.items) || [];
      const skipped = (body && body.skipped) || 0;

      const renderItem = function (x) {
        return h('div', { key: x.id, style: S.listRow },
          h('span', { style: Object.assign({}, x.ok ? S.ok : S.err, { width: 18, flexShrink: 0 }) }, x.ok ? '✓' : '✗'),
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('div', { style: S.listTitle }, x.label),
            h('div', { style: S.listSub }, x.detail || ''),
          ),
        );
      };

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1, minWidth: 0 } }, '测试'),
          ),
          h('div', { style: S.listSub }, '快速自测 12 项；全量回归 = 自检 + 真实数据冒烟 + 读写闭环。都会真的做操作。'),
          h('div', { style: Object.assign({}, S.row, { justifyContent: 'flex-start', gap: 10, marginTop: 12 }) },
            h('button', { style: S.btn, onClick: function () { run('selftest'); } }, busy === 'selftest' ? '运行中…' : '快速自测'),
            h('button', { style: S.btn, onClick: function () { run('regression'); } }, busy === 'regression' ? '运行中…' : '全量回归'),
          ),
          err ? h('div', { style: Object.assign({}, S.err, { marginTop: 10 }) }, err) : null,
          body ? h('div', { style: Object.assign({}, body.ok ? S.ok : S.err, { marginTop: 10, fontSize: 13 }) },
            (body.ok ? '全部通过' : '有失败项') + ' · ' + body.passed + '/' + body.total
            + (skipped ? '（' + skipped + ' 项跳过）' : ''),
          ) : null,
          body && body.groups === undefined ? h('div', { style: Object.assign({}, S.hint, { marginTop: 6 }) }, '提示：单元测试需要在仓库里跑（node test/run.mjs），面板跑运行期回归。') : null,
        ),
        groups
          ? groups.map(function (g) {
              return h('div', { key: g.name },
                h('div', { style: Object.assign({}, S.hint, { margin: '10px 2px 4px', fontWeight: 600 }) }, g.name),
                (g.items || []).map(renderItem),
              );
            })
          : items.map(renderItem),
      );
    }

    function ModulesView() {
      const [data, setData] = useState(null);
      const [err, setErr] = useState('');
      const [note, setNote] = useState('');
      const [busy, setBusy] = useState(false);
      const [confirmPkg, setConfirmPkg] = useState('');

      const load = useCallback(function () {
        setErr('');
        setBusy(true);
        api('/modules/managed')
          .then(function (r) { setData(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      useEffect(function () { load(); }, [load]);

      const installOfficial = function () {
        setNote('');
        setBusy(true);
        apiPost('/modules/install-official', {})
          .then(function (r) {
            setNote('官方模块：复制 ' + ((r && r.copied) || []).length + '，跳过 ' + ((r && r.skipped) || []).length + '（重启后生效）');
            return load();
          })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      };

      const installZip = function (file) {
        if (!file) return;
        setNote('读取 zip…');
        setBusy(true);
        const reader = new FileReader();
        reader.onload = function () {
          const b64 = String(reader.result || '').split(',')[1] || '';
          apiPost('/modules/install-zip', { data: b64 })
            .then(function (r) {
              setNote('已安装 ' + ((r && r.id) || '模块') + '（默认停用，需手动启用）');
              return load();
            })
            .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
            .then(function () { setBusy(false); });
        };
        reader.onerror = function () { setErr('读文件失败'); setBusy(false); };
        reader.readAsDataURL(file);
      };

      const toggle = function (m) {
        setNote('');
        setBusy(true);
        apiPost('/modules/toggle', { id: m.id, enabled: !m.enabled })
          .then(function () {
            setNote((m.enabled ? '已停用 ' : '已启用 ') + m.name + '（重启 DSH 后生效）');
            return load();
          })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      };

      const items = (data && data.items) || [];
      const builtin = items.filter(function (x) { return x.source === 'builtin'; });
      const external = items.filter(function (x) { return x.source === 'external'; });

      const renderRow = function (m) {
        return h('div', { key: m.source + m.id, style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1, minWidth: 0 } }, m.name),
            h(StatusBadge, { on: m.enabled }),
          ),
          h('div', { style: S.listSub }, m.id + ' · ' + m.version + (m.author ? ' · ' + m.author : '')),
          m.description ? h('div', { style: S.hint }, m.description) : null,
          m.kind ? h('div', { style: S.listSub }, '数据类 ' + m.kind + ' · 工具 ' + m.tools + ' · 任务 ' + m.tasks) : null,
          h('div', { style: Object.assign({}, S.row, { marginTop: 10, justifyContent: 'flex-start', gap: 8 }) },
            h('button', { style: S.btn, onClick: function () { toggle(m); } }, m.enabled ? '停用' : '启用'),
            m.source === 'external'
              ? h('button', { style: S.btnDanger, onClick: function () {
                  if (confirmPkg !== m.id) { setConfirmPkg(m.id); setNote('再点一次确认卸载（移到归档，可恢复）'); return; }
                  setConfirmPkg('');
                  setBusy(true);
                  apiPost('/modules/uninstall', { id: m.id, confirm: true })
                    .then(function () { setNote('已卸载 ' + m.name); return load(); })
                    .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
                    .then(function () { setBusy(false); });
                } }, confirmPkg === m.id ? '确认卸载' : '卸载')
              : null,
          ),
        );
      };

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1 } }, '模块'),
            h('button', { style: S.btn, onClick: load }, busy ? '读取中…' : '刷新'),
          ),
          h('div', { style: S.listSub }, '内置 ' + builtin.length + ' · 外部 ' + external.length),
          data && data.root ? h('div', { style: S.mono }, '外部模块目录：' + data.root) : null,
          data && !data.modulesEnabled
            ? h('div', { style: Object.assign({}, S.warn, { marginTop: 8 }) }, '外部模块功能未开启（config.modulesEnabled）')
            : null,
          h('div', { style: Object.assign({}, S.hint, { marginTop: 8 }) }, '模块是可执行代码，只启用你信任的。启用/停用需重启 DSH 生效。'),
          h('div', { style: Object.assign({}, S.row, { marginTop: 12, justifyContent: 'flex-start', gap: 10 }) },
            h('button', { style: S.btn, onClick: installOfficial }, '铺设官方模块'),
            h('label', { style: Object.assign({}, S.btn, { display: 'inline-flex', alignItems: 'center' }) },
              '安装 zip…',
              h('input', {
                type: 'file', accept: '.zip', style: { display: 'none' },
                onChange: function (e) { installZip(e.target.files && e.target.files[0]); },
              }),
            ),
          ),
          err ? h('div', { style: Object.assign({}, S.err, { marginTop: 8 }) }, err) : null,
          note ? h('div', { style: Object.assign({}, S.ok, { marginTop: 8 }) }, note) : null,
        ),
        (data && data.errors || []).length
          ? h('div', { style: S.card },
              h('div', { style: S.err }, '扫描问题 ' + data.errors.length),
              data.errors.slice(0, 5).map(function (e, i) { return h('div', { key: i, style: S.hint }, e.error); }),
            )
          : null,
        external.length ? h('div', null,
          h('div', { style: Object.assign({}, S.hint, { margin: '12px 2px 6px', fontWeight: 600 }) }, '外部 · ' + external.length),
          external.map(renderRow),
        ) : null,
        h('div', { style: Object.assign({}, S.hint, { margin: '12px 2px 6px', fontWeight: 600 }) }, '内置 · ' + builtin.length),
        builtin.map(renderRow),
      );
    }

    function RegistryPaths() {
      const [data, setData] = useState(null);
      const [err, setErr] = useState('');
      const [note, setNote] = useState('');
      const [busy, setBusy] = useState(false);
      const [editing, setEditing] = useState({});
      const [check, setCheck] = useState(null);
      const [savedKey, setSavedKey] = useState('');

      const load = useCallback(function () {
        setErr('');
        setBusy(true);
        api('/paths/registry')
          .then(function (r) { setData(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      const runCheck = useCallback(function () {
        setErr('');
        setBusy(true);
        api('/paths/registry/check')
          .then(function (r) { setCheck(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      useEffect(function () { load(); }, [load]);

      const save = function (item) {
        const key = item.section + '.' + item.id;
        const next = editing[key];
        if (next === undefined || next === item.path) { setNote('没有改动'); return; }
        setNote('');
        setBusy(true);
        apiPost('/paths/registry', { section: item.section, id: item.id, path: next })
          .then(function () { setSavedKey(key); setNote(''); return load(); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      };

      const items = (data && data.items) || [];
      const missing = items.filter(function (x) { return !x.exists; });
      const [openSec, setOpenSec] = useState({ kinds: true });
      const secGroups = ['kinds', 'configs', 'states', 'logs', 'caches'].map(function (sec) {
        return { sec: sec, items: items.filter(function (x) { return x.section === sec; }) };
      }).filter(function (g) { return g.items.length > 0; });
      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1 } }, '注册表路径（可调）'),
            h('button', { style: S.btn, onClick: runCheck }, '体检'),
            h('button', { style: S.btn, onClick: load }, '刷新'),
          ),
          h('div', { style: S.hint }, '改的是 _registry.json（数据路径唯一真相源），保存立即生效，写前自动备份。'),
          data ? h('div', { style: S.mono }, '数据根：' + data.root) : null,
          err ? h('div', { style: S.err }, err) : null,
          note ? h('div', { style: S.ok }, note) : null,
          missing.length ? h('div', { style: S.err }, '有 ' + missing.length + ' 条登记了但目录不存在') : null,
        ),
        check ? h('div', { style: S.card },
          h('div', { style: S.row }, h('b', null, '体检结果'), h('span', { style: check.ok ? S.ok : S.err }, check.ok ? '通过' : '有问题')),
          (check.missing || []).slice(0, 10).map(function (x, i) {
            return h('div', { key: 'm' + i, style: S.hint }, '缺失：' + (SECTION_CN[x.section] || x.section) + ' · ' + x.id + '（' + x.path + '）');
          }),
        ) : null,
        !items.length ? h('div', { style: S.card }, h('div', { style: S.hint }, '没有可调路径（业务插件未启用？）')) : null,
        secGroups.map(function (g) {
          const open = openSec[g.sec] === true;
          return h('div', { key: g.sec },
            h('div', {
              style: Object.assign({}, S.listRow, { paddingTop: 12 }),
              onClick: function () { setOpenSec(function (p) { const n = Object.assign({}, p); n[g.sec] = !open; return n; }); },
            },
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('div', { style: S.listTitle }, SECTION_CN[g.sec] || g.sec),
                h('div', { style: S.listSub }, g.items.length + ' 项'),
              ),
              h('span', { style: Object.assign({}, S.hint, { paddingRight: 4 }) }, open ? '收起' : '展开'),
            ),
            !open ? null : g.items.map(function (item) {
          const key = item.section + '.' + item.id;
          const val = editing[key] !== undefined ? editing[key] : item.path;
          return h('div', { key: key, style: S.card },
            h('div', { style: S.row },
              h('b', { style: { flex: 1, minWidth: 0 } }, item.label),
              h('span', { style: item.exists ? S.ok : S.err }, item.exists ? '✓' : '缺失'),
            ),
            h('div', { style: S.listSub }, (SECTION_CN[item.section] || item.section) + ' · ' + item.id),
            savedKey === key ? h('div', { style: Object.assign({}, S.ok, { marginTop: 4 }) }, '✓ 已保存（旧配置在 archive/bak/registry/）') : null,
            h('div', { style: S.row },
              h('input', {
                style: Object.assign({}, S.input, { flex: 1 }),
                value: val,
                onChange: function (e) { const v = e.target.value; setEditing(function (p) { const n = Object.assign({}, p); n[key] = v; return n; }); },
              }),
              h('button', { style: S.btn, onClick: function () { save(item); } }, '保存'),
            ),
          );
            }),
          );
        }),
      );
    }

    function Health() {
      const [diag, setDiag] = useState(null);
      const [audit, setAudit] = useState(null);
      const [err, setErr] = useState('');
      const [busy, setBusy] = useState(false);

      const load = useCallback(function () {
        setErr('');
        setBusy(true);
        Promise.all([api('/diagnose'), api('/audit')])
          .then(function (rs) { setDiag(rs[0]); setAudit(rs[1]); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      useEffect(function () { load(); }, [load]);

      const items = (diag && diag.items) || [];
      const bad = items.filter(function (x) { return !x.ok; });
      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', { style: { flex: 1 } }, '体检'),
            h('span', { style: bad.length ? S.err : S.ok }, bad.length ? bad.length + ' 项异常' : '全部通过'),
            h('button', { style: S.btn, onClick: load }, '重新检查'),
          ),
          h('div', { style: S.hint }, '逐项检查注册表/路径/写权限/模型/事件桥/调度器/任务状态/日志目录。'),
          err ? h('div', { style: S.err }, err) : null,
          busy ? h('div', { style: S.hint }, '检查中…') : null,
        ),
        items.map(function (x) {
          return h('div', { key: x.id, style: S.listRow },
            h('span', { style: Object.assign({}, x.ok ? S.ok : S.err, { width: 18, flexShrink: 0 }) }, x.ok ? '✓' : '✗'),
            h('div', { style: { flex: 1, minWidth: 0 } },
              h('div', { style: S.listTitle }, x.label),
              h('div', { style: S.listSub }, x.detail || ''),
            ),
          );
        }),
        audit && audit.length ? h('div', null,
          h('div', { style: S.card }, h('b', null, '最近管理操作')),
          audit.slice(0, 12).map(function (x, i) {
            return h('div', { key: i, style: S.listRow },
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('div', { style: S.listTitle }, x.action),
                h('div', { style: S.listSub }, new Date(x.at).toLocaleString() + ' · ' + (x.ok ? 'ok' : 'fail')),
              ),
            );
          }),
        ) : null,
      );
    }

    class Boundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { err: '' };
      }
      static getDerivedStateFromError(e) {
        return { err: String(e && e.message ? e.message : e) };
      }
      render() {
        if (this.state.err) {
          return h('div', { style: { padding: 10, color: '#e6a0a0', fontSize: 12, lineHeight: 1.5 } },
            '这个页面出错了：' + this.state.err,
            h('div', { style: { marginTop: 6, opacity: 0.7 } }, '点左上返回，或重启 DSH 后再试。'),
          );
        }
        return this.props.children;
      }
    }

    function Section() {
      const [data, setData] = useState(null);
      const [paths, setPaths] = useState(null);
      const [cats, setCats] = useState(null);
      const [err, setErr] = useState('');
      const [loading, setLoading] = useState(true);
      const [setId, setSetId] = useState(null);
      const [setLabel, setSetLabel] = useState('');
      const [nav, setNav] = useState(null);
      const [pathInfo, setPathInfo] = useState(null);
      const [managed, setManaged] = useState(null);
      /** 每个视图的滚动位置（返回时恢复，不跳回顶部）。 */
      const scrollMem = useRef({});
      const rootRef = useRef(null);

      /** 向上找真正的滚动容器（DSH 设置页的滚动层不是 window）。 */
      const scrollParentOf = function (el) {
        let p = el && el.parentElement;
        while (p) {
          const st = window.getComputedStyle(p);
          if (/(auto|scroll|overlay)/.test(st.overflowY) && p.scrollHeight > p.clientHeight) return p;
          p = p.parentElement;
        }
        return document.scrollingElement || document.documentElement;
      };

      const viewKey = function () { return (nav || 'home') + '|' + (setId || ''); };

      const load = useCallback(function () {
        setLoading(true);
        setErr('');
        // ★ 2026-12-11：逐项容错。以前一个端点失败就 setErr，
        //   而渲染处是 `!err && body` ⇒ 整页空白（实测「好干净啊」）。
        //   现在任一失败只影响对应区块，页面照常出来。
        const soft = function (p) { return p.catch(function () { return null; }); };
        Promise.all([
          soft(api('/data/list')),
          soft(api('/paths/list')),
          soft(api('/modules')),
          soft(api('/paths/info')),
          soft(api('/modules/managed')),
        ])
          .then(function (r) {
            setData(r[0]);
            setPaths(r[1]);
            setCats(r[2] && r[2].categories ? r[2].categories : null);
            setPathInfo(r[3] || null);
            setManaged(r[4] || null);
            setErr('');
          })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setLoading(false); });
      }, []);

      useEffect(function () { load(); }, [load]);

      const catList = cats && cats.length ? cats : FALLBACK_CATS;
      const navItem = nav ? (NAV5.filter(function (n) { return n.id === nav; })[0] || null) : null;

      const back = function () {
        if (setId) { setSetId(null); setSetLabel(''); return; }
        if (nav) { setNav(null); return; }
      };

      const jumpTo = function (i) {
        if (i === 0) { setNav(null); setSetId(null); setSetLabel(''); return; }
        if (i === 1) { setSetId(null); setSetLabel(''); }
      };
      const crumbs = ['Bnn 机器人'];
      if (navItem) crumbs.push(navItem.label);
      if (setId) crumbs.push(setLabel || setId);

      // 首页用 CatHome（已验证可显示的渲染路径），数据全部收在「Bot 数据」这一个卡片下
      // 只收真正的数据类（有 kind）。system/* 与 memoir 是功能入口，
      // 放进「Bot 数据」点进去会报「未知数据类别」。
      const dataModules = [];
      (cats || FALLBACK_CATS).forEach(function (c) {
        (c.modules || []).forEach(function (m) { if (m.kind) dataModules.push(m); });
      });
      const homeCats = NAV5.map(function (n) {
        return {
          id: n.id, label: n.label, desc: n.desc, icon: n.icon,
          modules: n.id === 'data' ? dataModules : [],
        };
      });

      /* bnnbot-section-guard */
      let body = null;
      if (!nav) {
        body = h(CatHome, {
          cats: homeCats,
          onOpen: function (c) { setNav(c.id); setSetId(null); setSetLabel(''); },
          onJump: function (target) {
            const map = { tasks: 'maint', plugins: 'modules', paths: 'config', overview: 'status' };
            setNav(map[target] || 'status'); setSetId(null); setSetLabel('');
          },
        });
      } else if (nav === 'data') {
        body = setId
          ? h(ContentBrowser, { kind: setId, label: setLabel })
          : h(DataSetList, {
              cat: homeCats.filter(function (c) { return c.id === 'data'; })[0],
              onOpen: function (kind, label) { setSetId(kind); setSetLabel(label); },
            });
      } else if (nav === 'modules') {
        body = h(BotModulesView, null);
      } else if (nav === 'config') {
        body = h(BotConfigView, { paths: paths, pathInfo: pathInfo, managed: managed });
      } else if (nav === 'status') {
        body = h(BotStatusView, { data: data });
      } else if (nav === 'maint') {
        body = h(BotMaintView, null);
      }

      return h('div', { style: S.wrap, ref: rootRef },
        h('div', { style: S.header },
          h('button', {
            style: S.backBtn,
            onClick: nav ? function () {
              // 本地回退（保证「从哪里来回哪里去」），history 由 popstate 兜住物理返回键
              back();
            } : load,
          }, nav ? ICON_BACK : ICON_REFRESH),
          h('div', { style: S.headerMain },
            h('div', { style: S.headerTitle }, crumbs[crumbs.length - 1]),
            h('div', { style: S.headerSub },
              crumbs.map(function (c, i) {
                const last = i === crumbs.length - 1;
                return h('span', { key: i },
                  h('span', {
                    style: last ? null : { cursor: 'pointer', borderBottom: '1px dotted currentColor', opacity: 0.85 },
                    onClick: last ? null : function () { jumpTo(i); },
                  }, c),
                  last ? null : h('span', { style: { opacity: 0.4 } }, ' › '),
                );
              }),
            ),
          ),
        ),
        loading && h(Loading, null),
        err ? h('div', { style: S.err }, '部分数据加载失败：' + err) : null,
        !loading && h(Boundary, null, body),
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', function () {
          return ctx.slots.register({
            name: 'settings.section',
            id: 'bnnbot',
            order: 33,
            label: function () { return 'Bnn 机器人'; },
          }, Section);
        });
      },
    };
  },
});
