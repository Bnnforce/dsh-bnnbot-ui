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
    const { useState, useEffect, useCallback } = React;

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

    async function api(path, params) {
      const qs = params ? '?' + new URLSearchParams(params).toString() : '';
      let t = await ensureToken(false);
      let r = await fetch(BASE + path + qs, { headers: { 'x-bnnbot-token': t } });
      if (r.status === 403) {
        t = await ensureToken(true);
        r = await fetch(BASE + path + qs, { headers: { 'x-bnnbot-token': t } });
      }
      const j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
      if (j && j.ok === false) throw new Error(j.error || '接口返回失败');
      return j.data;
    }

    async function apiPost(path, body) {
      let t = await ensureToken(false);
      let r = await fetch(BASE + path, {
        method: 'POST',
        headers: { 'x-bnnbot-token': t, 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
      if (r.status === 403) {
        t = await ensureToken(true);
        r = await fetch(BASE + path, {
          method: 'POST',
          headers: { 'x-bnnbot-token': t, 'content-type': 'application/json' },
          body: JSON.stringify(body || {}),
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

    const S = {
      wrap: { padding: '12px 14px', fontSize: 13, lineHeight: 1.6, color: 'inherit' },
      tabs: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' },
      tab: {
        padding: '4px 10px', borderRadius: 6, border: '1px solid ' + LINE,
        background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12,
      },
      tabOn: {
        padding: '4px 10px', borderRadius: 6, border: '1px solid ' + ACCENT,
        background: SOFT, color: 'inherit', cursor: 'pointer', fontSize: 12, fontWeight: 600,
      },
      hint: { opacity: 0.65, fontSize: 12 },
      err: { color: RED, fontSize: 12, whiteSpace: 'pre-wrap' },
      ok: { color: GREEN, fontSize: 12 },
      card: { border: '1px solid ' + LINE, borderRadius: 8, padding: '8px 10px', marginBottom: 8, background: 'transparent' },
      row: { display: 'flex', justifyContent: 'space-between', gap: 10, padding: '2px 0' },
      mono: { fontFamily: 'monospace', fontSize: 11, wordBreak: 'break-all', opacity: 0.85 },
      input: {
        flex: 1, minWidth: 0, padding: '4px 6px', fontSize: 12, borderRadius: 6,
        border: '1px solid ' + LINE, background: 'transparent', color: 'inherit',
      },
      badge: { fontSize: 11, padding: '0 6px', borderRadius: 4, marginLeft: 6 },
      pre: {
        background: SOFT, border: '1px solid ' + LINE, borderRadius: 6, padding: 8,
        fontSize: 11, maxHeight: 260, overflow: 'auto', whiteSpace: 'pre-wrap',
        wordBreak: 'break-all', color: 'inherit',
      },
      btn: {
        padding: '3px 8px', borderRadius: 5, border: '1px solid ' + LINE,
        background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 11,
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
      if (!d) return h('div', { style: S.hint }, '加载中…');
      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row }, h('b', null, '数据根'), h('span', { style: S.mono }, d.root)),
          h('div', { style: S.row }, h('span', null, '登记条目'), h('span', null, String(d.totalEntries))),
        ),
        d.sections.map(function (s) {
          return h('div', { key: s.key, style: S.card },
            h('div', { style: S.row },
              h('b', null, s.label),
              h('span', null, s.present + ' / ' + s.declared + ' 条 · ' + human(s.bytes)),
            ),
          );
        }),
        h('div', { style: S.hint }, '「内容」页可以逐条展开看。'),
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
                h('div', { style: S.mono }, k.id + ' · ' + k.format + ' · ' + k.scope + ' · 写者 ' + k.writer),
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

      if (!d) return h('div', { style: S.hint }, '加载中…');

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', null, '路径来源'),
            h('span', null, d.source === 'snapshot' ? '业务包快照' : '兜底推导'),
          ),
          d.reason ? h('div', { style: S.hint }, d.reason) : null,
          d.generatedAt ? h('div', { style: S.hint }, '快照时间 ' + d.generatedAt) : null,
        ),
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
      const [busy, setBusy] = useState(false);

      const load = useCallback(function () {
        setErr('');
        setBusy(true);
        api('/plugins')
          .then(function (r) { setInfo(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      useEffect(function () { load(); }, [load]);

      const items = (info && info.items) || [];
      const on = items.filter(function (x) { return x.enabled; }).length;

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', null, '插件'),
            h('button', { style: S.btn, onClick: load }, '刷新'),
          ),
          h('div', { style: S.hint }, '启用状态来自 profile 的 cordis.patch.yml。这里是**只读**：改开关要写 patch 并重启，面板不做这件事，免得误点。'),
          h('div', { style: S.hint }, '当前启用 ' + on + ' / ' + items.length),
          err ? h('div', { style: S.err }, err) : null,
          busy ? h('div', { style: S.hint }, '加载中…') : null,
        ),
        items.map(function (x) {
          return h('div', { key: x.pkg, style: S.card },
            h('div', { style: S.row },
              h('b', null, x.id),
              h('span', { style: x.enabled ? S.ok : S.err }, x.enabled ? '启用' : '停用'),
            ),
            h('div', { style: S.mono }, x.pkg),
            h('div', { style: S.hint }, x.note),
          );
        }),
      );
    }


    function RegistryPaths() {
      const [data, setData] = useState(null);
      const [err, setErr] = useState('');
      const [note, setNote] = useState('');
      const [busy, setBusy] = useState(false);
      const [editing, setEditing] = useState({});
      const [check, setCheck] = useState(null);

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

      const save = useCallback(function (item) {
        const next = editing[item.section + '.' + item.id];
        if (next === undefined || next === item.path) { setNote('没有改动'); return; }
        setNote('');
        setBusy(true);
        apiPost('/paths/registry', { section: item.section, id: item.id, path: next })
          .then(function () {
            setNote('已保存：' + item.section + '.' + item.id + ' → ' + next + '（备份在 archive/bak/registry/）');
            return load();
          })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, [editing, load]);

      useEffect(function () { load(); }, [load]);

      const items = (data && data.items) || [];
      const missing = items.filter(function (x) { return !x.exists; });

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', null, '注册表路径（可调）'),
            h('button', { style: S.btn, onClick: runCheck }, '体检'),
            h('button', { style: S.btn, onClick: load }, '刷新'),
          ),
          h('div', { style: S.hint }, '改的是 Bot/用户数据/_registry.json —— 数据路径的唯一真相源，保存后立即生效，不用重启。写前自动备份到 archive/bak/registry/。'),
          data ? h('div', { style: S.mono }, '数据根：' + data.root) : null,
          err ? h('div', { style: S.err }, err) : null,
          note ? h('div', { style: S.ok }, note) : null,
          busy ? h('div', { style: S.hint }, '处理中…') : null,
          missing.length ? h('div', { style: S.err }, '有 ' + missing.length + ' 条登记了但目录不存在（见下面红点）') : null,
        ),
        check ? h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', null, '体检结果'),
            h('span', { style: check.ok ? S.ok : S.err }, check.ok ? '通过' : ('缺 ' + (check.missing || []).length + ' / 非法 ' + (check.invalid || []).length)),
          ),
          (check.invalid || []).map(function (x, i) {
            return h('div', { key: 'i' + i, style: S.err }, x.section + '.' + x.id + '：' + x.error);
          }),
          (check.missing || []).slice(0, 20).map(function (x, i) {
            return h('div', { key: 'm' + i, style: S.hint }, '缺失：' + x.section + '.' + x.id + '（' + x.path + '）');
          }),
        ) : null,
        items.map(function (item) {
          const key = item.section + '.' + item.id;
          const val = editing[key] !== undefined ? editing[key] : item.path;
          return h('div', { key: key, style: S.card },
            h('div', { style: S.row },
              h('b', null, item.label),
              h('span', { style: S.mono }, key),
              h('span', { style: item.exists ? S.ok : S.err }, item.exists ? '存在 ' + item.entries + ' 项' : '目录不存在'),
            ),
            h('div', { style: S.row },
              h('input', {
                style: S.input,
                value: val,
                onChange: function (e) {
                  const v = e.target.value;
                  setEditing(function (prev) { const n = Object.assign({}, prev); n[key] = v; return n; });
                },
              }),
              h('button', { style: S.btn, onClick: function () { save(item); } }, '保存'),
            ),
            h('div', { style: S.hint }, (item.legacy ? '旧位置：' + item.legacy + ' ｜ ' : '') + 'writer: ' + (item.writer || '-')),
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
            h('b', null, '体检'),
            h('span', { style: bad.length ? S.err : S.ok }, bad.length ? (bad.length + ' 项异常') : '全部通过'),
            h('button', { style: S.btn, onClick: load }, '重新检查'),
          ),
          h('div', { style: S.hint }, '逐项检查注册表/路径/写权限/模型/事件桥/调度器/任务状态/日志目录。'),
          err ? h('div', { style: S.err }, err) : null,
          busy ? h('div', { style: S.hint }, '检查中…') : null,
        ),
        items.map(function (x) {
          return h('div', { key: x.id, style: S.row },
            h('span', { style: x.ok ? S.ok : S.err }, x.ok ? '✓' : '✗'),
            h('span', null, x.label),
            h('span', { style: S.hint }, x.detail || ''),
          );
        }),
        audit && audit.length ? h('div', { style: S.card },
          h('div', { style: S.row }, h('b', null, '最近管理操作')),
          audit.slice(0, 12).map(function (x, i) {
            return h('div', { key: i, style: S.row },
              h('span', { style: S.mono }, new Date(x.at).toLocaleString()),
              h('span', null, x.action),
              h('span', { style: x.ok ? S.ok : S.err }, x.ok ? 'ok' : 'fail'),
              h('span', { style: S.hint }, (x.args && JSON.stringify(x.args).slice(0, 40)) || ''),
            );
          }),
        ) : null,
      );
    }

    function Tasks() {
      const [state, setState] = useState({ tasks: [], started: null });
      const [err, setErr] = useState('');
      const [note, setNote] = useState('');
      const [busy, setBusy] = useState(false);
      const [hist, setHist] = useState({});
      const [every, setEvery] = useState({});

      const load = useCallback(function () {
        setErr('');
        setBusy(true);
        api('/tasks')
          .then(function (r) { setState(r || { tasks: [], started: null }); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      const post = useCallback(function (body, okText) {
        setNote('');
        setBusy(true);
        apiPost('/tasks', body)
          .then(function () {
            setNote(okText || '完成');
            return load();
          })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, [load]);

      const showHistory = useCallback(function (id) {
        apiPost('/tasks', { action: 'history', id: id })
          .then(function (r) { setHist(function (p) { const n = Object.assign({}, p); n[id] = (r && r.data && r.data.history) || []; return n; }); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); });
      }, []);

      useEffect(function () { load(); }, [load]);

      const tasks = state.tasks || [];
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
          h('div', { style: S.hint }, '插件内部调度，不依赖 qqbot。停止只影响定时执行，不影响手动「立即执行」。'),
          err ? h('div', { style: S.err }, err) : null,
          note ? h('div', { style: S.ok }, note) : null,
          busy ? h('div', { style: S.hint }, '处理中…') : null,
        ),
        tasks.map(function (t) {
          const rows = hist[t.id] || [];
          const val = every[t.id] !== undefined ? every[t.id] : String(mOf(t.everyMs));
          return h('div', { key: t.id, style: S.card },
            h('div', { style: S.row },
              h('b', null, t.label),
              h('span', { style: S.mono }, t.id),
              h('span', { style: t.enabled ? S.ok : S.hint }, t.enabled ? '启用' : '停用'),
              t.running ? h('span', { style: S.ok }, '正在跑') : null,
            ),
            h('div', { style: S.hint },
              (t.lastRunAt ? '上次：' + new Date(t.lastRunAt).toLocaleString() + '（' + (t.lastResult || '-') + '）' : '还没跑过')
              + (t.lastDetail ? ' · ' + t.lastDetail : '')),
            h('div', { style: S.row },
              h('span', { style: S.hint }, '周期（分钟）'),
              h('input', {
                style: S.input, value: val,
                onChange: function (e) { const v = e.target.value; setEvery(function (p) { const n = Object.assign({}, p); n[t.id] = v; return n; }); },
              }),
              h('button', { style: S.btn, onClick: function () { post({ action: 'configure', id: t.id, every_ms: Math.round(Number(val) * 60000) }, '周期已更新'); } }, '保存周期'),
            ),
            h('div', { style: Object.assign({}, S.row, { marginTop: 6 }) },
              h('button', { style: S.btn, onClick: function () { post({ action: 'run', id: t.id }, '已执行 ' + t.label); } }, '立即执行'),
              h('button', { style: S.btn, onClick: function () { showHistory(t.id); } }, '历史'),
              h('button', { style: S.btn, onClick: function () { post({ action: 'configure', id: t.id, enabled: !t.enabled }, t.enabled ? '已停用' : '已启用'); } }, t.enabled ? '停用' : '启用'),
            ),
            rows.length ? h('div', { style: S.card },
              rows.map(function (x, i) {
                return h('div', { key: i, style: S.row },
                  h('span', { style: S.mono }, new Date(x.at).toLocaleString()),
                  h('span', { style: x.ok ? S.ok : S.err }, x.ok ? 'ok' : 'fail'),
                  h('span', { style: S.hint }, (x.detail || '') + (x.ms ? '（' + x.ms + 'ms）' : '')),
                );
              }),
            ) : null,
          );
        }),
        tasks.length === 0 ? h('div', { style: S.hint }, '没有任务（业务插件未启用？）') : null,
      );
    }

    function Maintenance() {
      const [plan, setPlan] = useState(null);
      const [result, setResult] = useState(null);
      const [err, setErr] = useState('');
      const [busy, setBusy] = useState(false);
      const [confirm, setConfirm] = useState(false);

      const load = useCallback(function () {
        setErr('');
        setResult(null);
        setConfirm(false);
        setBusy(true);
        api('/data/maintenance')
          .then(function (r) { setPlan(r); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      const apply = useCallback(function () {
        setErr('');
        setBusy(true);
        apiPost('/data/maintenance', { apply: true })
          .then(function (r) { setResult(r); setPlan(null); setConfirm(false); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setBusy(false); });
      }, []);

      useEffect(function () { load(); }, [load]);

      return h('div', null,
        h('div', { style: S.card },
          h('div', { style: S.row },
            h('b', null, '保留期清理'),
            h('button', { style: S.btn, onClick: load }, '重新扫描'),
          ),
          h('div', { style: S.hint }, '按注册表的 retentionDays 找过期文件。清理是把文件移到 archive/trash/，不是删除，可恢复。'),
          err ? h('div', { style: S.err }, err) : null,
          busy ? h('div', { style: S.hint }, '处理中…') : null,
        ),
        plan ? h('div', { style: S.card },
          h('div', { style: S.row },
            h('span', null, '扫描 ' + plan.scanned + ' 个文件'),
            h('span', null, '过期 ' + plan.expiredFiles + ' 个 / ' + human(plan.expiredBytes)),
          ),
          (plan.items || []).map(function (x) {
            return h('div', { key: x.section + x.id, style: S.row },
              h('span', { style: S.mono }, x.section + '.' + x.id + '（保留 ' + x.days + ' 天）'),
              h('span', null, x.expired + ' / ' + x.files),
            );
          }),
          plan.expiredFiles > 0
            ? h('div', { style: Object.assign({}, S.row, { marginTop: 8 }) },
                h('button', { style: S.btn, onClick: function () { setConfirm(true); } }, '清理这 ' + plan.expiredFiles + ' 个文件'),
                confirm ? h('button', { style: S.btn, onClick: apply }, '确认，移动（可恢复）') : h('span', { style: S.hint }, '需二次确认'),
              )
            : h('div', { style: S.hint }, '没有过期文件。'),
        ) : null,
        result ? h('div', { style: S.card },
          h('div', { style: S.ok }, '已移动 ' + result.moved + ' 个文件（' + human(result.movedBytes) + '）'),
          h('div', { style: S.mono }, result.trashDir || '（无）'),
        ) : null,
      );
    }

    function Section() {
      const [tab, setTab] = useState('overview');
      const [data, setData] = useState(null);
      const [paths, setPaths] = useState(null);
      const [err, setErr] = useState('');
      const [loading, setLoading] = useState(true);

      const load = useCallback(function () {
        setLoading(true);
        setErr('');
        Promise.all([api('/data/list'), api('/paths/list')])
          .then(function (r) { setData(r[0]); setPaths(r[1]); })
          .catch(function (e) { setErr(String(e && e.message ? e.message : e)); })
          .then(function () { setLoading(false); });
      }, []);

      useEffect(function () { load(); }, [load]);

      const tabs = [['overview', '概览'], ['tasks', '任务中心'], ['kinds', '用户数据'], ['paths', '路径管理'], ['plugins', '插件'], ['maintenance', '维护']];

      return h('div', { style: S.wrap },
        h('div', { style: S.tabs },
          tabs.map(function (t) {
            return h('button', {
              key: t[0],
              style: tab === t[0] ? S.tabOn : S.tab,
              onClick: function () { setTab(t[0]); },
            }, t[1]);
          }),
          h('button', { style: S.btn, onClick: load }, '刷新'),
        ),
        loading && h('div', { style: S.hint }, '加载中…'),
        err && h('div', { style: S.err }, '加载失败：' + err),
        !loading && !err && (
          tab === 'overview' ? h('div', null, h(Overview, { data: data }), h(Health, null))
            : tab === 'tasks' ? h(Tasks, null)
              : tab === 'kinds' ? h(Kinds, { data: data })
                : tab === 'paths' ? h('div', null, h(Paths, { data: paths }), h(RegistryPaths, null))
                  : tab === 'plugins' ? h(Plugins, null)
                    : h(Maintenance, null)
        ),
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
