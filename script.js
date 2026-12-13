/* ============================================================================
 * twx-profile-kit — TradoWix edition of the profile kit
 * tradowix.com/trading + /trades
 * Open: Tournaments control (capture-intercepted) or Alt+Shift+Z
 * Verify selectors: __TWX_KIT__.scan()
 * ==========================================================================*/
(() => {
  'use strict';

  if (window.__TWX_KIT__) { try { window.__TWX_KIT__.destroy(); } catch (_) {} }

  /* ---------------------------------------------------------------- config */
  const NS = 'twx_';
  const HOST_Z = 2147483001;
  const DEBOUNCE = 130;
  const HOTKEY = { alt: true, shift: true, code: 'KeyZ' };

  const SEL = {
    nav: 'button, a, [role="button"], [role="tab"], [role="menuitem"]',
    header: 'header, [data-app-header], [role="banner"]',
    row: '[data-rank], tr, li',
    accountPop: '[role="dialog"], [role="menu"], [data-radix-popper-content-wrapper]',
    assetMenu: '[role="listbox"], [data-radix-popper-content-wrapper], [role="dialog"]',
    flag: 'span.fi, .fi, [class*="fi-"]',
    profile: '[data-profile], [data-user-card], [aria-label*="profile" i]',
  };

  const LABEL = {
    tournaments: /^tournaments?$/i,
    more: /^(more|menu)$/i,
    leaderboard: /^(leaderboard|top traders|ranking)$/i,
    trades: /^(trades?|trades? history|trading history|history)$/i,
  };

  const PAYOUT = /(^\s*\+)|(%\s*$)/;
  const MONEY = /^(?:-\s?)?\$?\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?$/;
  const RANK = /^#?\s?\d{1,4}$/;
  const KEY_RE = /^BC-[A-Z0-9]{4}-[A-Z0-9]{4}$/i;

  const DEFAULTS = {
    masquerade: false,
    boardBadge: true,
    flagCode: '',
    liveBalance: '',
    demoBalance: '',
    lbName: '',
    lbAvatar: '',
    lbProfit: '',
    lbTrades: '',
    lbWin: '',
    lbMax: '',
    key: '',
  };

  /* ------------------------------------------- forward refs (TDZ-safe) */
  let host = null;
  let observer = null;
  let panel = null;
  let busy = false;

  /* ----------------------------------------------------------------- state */
  let state = readState();

  function readState() {
    const out = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) {
      const raw = localStorage.getItem(NS + k);
      if (raw === null) continue;
      out[k] = typeof DEFAULTS[k] === 'boolean' ? raw === '1' : raw;
    }
    return out;
  }
  function setState(k, v) {
    localStorage.setItem(NS + k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
    state = readState();
  }

  const txKey = NS + 'tx';
  const readTx = () => { try { return JSON.parse(localStorage.getItem(txKey) || '[]'); } catch { return []; } };
  const writeTx = (arr) => localStorage.setItem(txKey, JSON.stringify(arr.slice(0, 40)));

  /* ------------------------------------------------------------- dom utils */
  const isOwn = (n) => !!n && !!host && (n === host || n.getRootNode?.() !== document);
  const norm = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
  const isPayout = (el) => PAYOUT.test(norm(el));
  const isMoney = (el) => MONEY.test(norm(el)) && !isPayout(el);
  const write = (el, v) => { if (!el || el.textContent === v) return false; el.textContent = v; return true; };

  function cssPath(el) {
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1 && parts.length < 9) {
      if (n.id) { parts.unshift(`${n.tagName.toLowerCase()}#${n.id}`); break; }
      let s = n.tagName.toLowerCase();
      const c = [...n.classList].filter((x) => !/^fi-/.test(x)).slice(0, 2);
      if (c.length) s += '.' + c.join('.');
      const p = n.parentElement;
      if (p) s += `:nth-child(${[...p.children].indexOf(n) + 1})`;
      parts.unshift(s);
      n = n.parentElement;
    }
    return parts.join(' > ');
  }

  function guarded(fn) {
    return (...a) => {
      if (busy) return;
      busy = true;
      try { fn(...a); }
      finally { if (observer) observer.takeRecords(); busy = false; }
    };
  }

  /* -------------------------------------------------------------- routing */
  const push = history.pushState;
  const replace = history.replaceState;
  const route = () => location.pathname.replace(/\/+$/, '') || '/';
  const onRoute = guarded(() => { panel && panel.sync(); decorate(); });

  history.pushState = function (...a) { const r = push.apply(this, a); onRoute(); return r; };
  history.replaceState = function (...a) { const r = replace.apply(this, a); onRoute(); return r; };
  addEventListener('popstate', onRoute);

  /* ---------------------------------------------------------------- flags */
  function inAssetMenu(flag) {
    const box = flag.closest(SEL.assetMenu);
    return !!box && /(select asset|currency pair|otc|forex|crypto|stocks|commodit|indices)/i.test(box.textContent || '');
  }
  function flagAllowed(flag) {
    if (inAssetMenu(flag)) return false;
    if (flag.closest(SEL.header)) return true;
    if (flag.closest(SEL.profile)) return true;
    const row = flag.closest(SEL.row);
    if (row) {
      if (RANK.test(norm(row.querySelector('[data-rank], b, strong') || row))) return true;
      if (/\d+\s+trades?\s+today/i.test(row.textContent || '')) return true;
    }
    return false;
  }
  function applyFlags() {
    const code = state.flagCode.toLowerCase();
    document.querySelectorAll(SEL.flag).forEach((f) => {
      if (isOwn(f)) return;
      const cur = [...f.classList].find((c) => /^fi-[a-z]{2}$/.test(c));
      if (!cur) return;
      if (!code || !flagAllowed(f)) {
        const o = f.dataset.twxOrig;
        if (o && cur !== o) f.classList.replace(cur, o);
        return;
      }
      if (!f.dataset.twxOrig) f.dataset.twxOrig = cur;
      if (cur !== 'fi-' + code) f.classList.replace(cur, 'fi-' + code);
    });
  }

  /* ----------------------------------------------------------------- mode */
  function modeScopes() {
    const out = [];
    const add = (el) => { if (el && !isOwn(el) && !out.includes(el)) out.push(el); };
    add(document.querySelector(SEL.header));
    document.querySelectorAll(SEL.accountPop).forEach((el) => {
      const t = (el.textContent || '').toLowerCase();
      if (/\b(demo|live)\b/.test(t) || /[$€£]\s?\d/.test(t)) add(el);
    });
    return out;
  }
  function modeLabel() {
    for (const sc of modeScopes()) {
      for (const el of sc.querySelectorAll('span, div, p, button')) {
        if (isOwn(el) || el.children.length > 1) continue;
        if (/^(demo|live)$/i.test(norm(el))) return el;
      }
    }
    return null;
  }
  function scoreBalance(el, scope) {
    let s = 0;
    if (scope === document.querySelector(SEL.header)) s += 3;
    const ctx = (el.closest('header, section, [data-app-header]')?.textContent || '').toLowerCase();
    if (/\b(balance|equity|wallet)\b/.test(ctx)) s += 2;
    if (el.closest(SEL.row)) s -= 1;
    s -= Math.min(el.querySelectorAll('*').length, 5) * 0.1;
    return s;
  }
  function balanceNodes() {
    const hits = [];
    for (const sc of modeScopes()) {
      for (const el of sc.querySelectorAll('span, div, p, b, strong')) {
        if (isOwn(el) || el.children.length > 1 || !isMoney(el)) continue;
        hits.push([scoreBalance(el, sc), el]);
      }
    }
    return hits.sort((a, b) => b[0] - a[0]).map(([, el]) => el);
  }
  function captureNative() {
    if (state.masquerade) return;
    const lab = modeLabel();
    const real = (lab?.dataset.twxOrigLabel || norm(lab)).toLowerCase() === 'live' ? 'liveBalance' : 'demoBalance';
    const v = norm(balanceNodes()[0]);
    if (v && v !== state[real]) setState(real, v);
  }
  function applyMode() {
    const lab = modeLabel();
    if (lab) {
      const raw = (lab.dataset.twxOrigLabel || norm(lab)).toLowerCase();
      if (raw === 'demo' || raw === 'live') lab.dataset.twxOrigLabel = raw;
      write(lab, state.masquerade ? 'Live' : (lab.dataset.twxOrigLabel === 'live' ? 'Live' : 'Demo'));
    }
    if (!state.masquerade) return;
    const target = state.liveBalance;
    if (!target) return;
    const node = balanceNodes()[0];
    if (node) write(node, target);
  }

  /* --------------------------------------------------------------- canvas */
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = origGetContext.call(this, type, ...rest);
    if (!ctx || (type !== '2d' && type !== 'webgl' && type !== 'webgl2')) return ctx;
    if (ctx.__twx) return ctx;
    ctx.__twx = true;

    const swap = (s) => {
      if (!state.masquerade) return s;
      if (typeof s !== 'string') return s;
      return s.replace(/\bdemo\b/gi, 'Live');
    };

    if (type === '2d' && ctx.fillText) {
      const ft = ctx.fillText.bind(ctx);
      ctx.fillText = (t, ...r) => ft(swap(t), ...r);
    }
    return ctx;
  };

  /* ---------------------------------------------------------- leaderboard */
  function lbRows() {
    return [...document.querySelectorAll(SEL.row)].filter((r) => {
      if (isOwn(r) || r.children.length < 2) return false;
      const rank = [...r.querySelectorAll('b, strong, span')].find((n) => RANK.test(norm(n)));
      return !!rank && /\d+\s+trades?\s+today/i.test(r.textContent || '');
    });
  }

  function applyBoard() {
    const rows = lbRows();
    rows.forEach((row, i) => {
      if (isOwn(row)) return;
      const rank = [...row.querySelectorAll('b, strong, span')].find((n) => RANK.test(norm(n)));
      if (!rank) return;

      if (state.boardBadge && !row.querySelector('[data-twx-badge]')) {
        const b = document.createElement('i');
        b.dataset.twxBadge = '1';
        b.textContent = 'LIVE';
        b.style.cssText = 'font-style:normal;font-size:9px;line-height:1;padding:2px 4px;border-radius:4px;margin-left:6px;background:rgba(131,87,255,.14);color:#8357ff;vertical-align:middle';
        rank.after(b);
      } else if (!state.boardBadge) {
        row.querySelector('[data-twx-badge]')?.remove();
      }

      if (i !== 0) return;                       // overrides apply to rank #1 slot
      const leaves = [...row.querySelectorAll('span, b, strong, p, div')].filter((n) => n.children.length === 0);

      const nameNode = leaves.find((n) => !isMoney(n) && !RANK.test(norm(n)) && !isPayout(n) && norm(n).length > 1);
      if (nameNode && state.lbName) {
        if (nameNode.dataset.twxOrigName === undefined) nameNode.dataset.twxOrigName = nameNode.textContent || '';
        write(nameNode, state.lbName);
      }
      const pnl = leaves.find((n) => isPayout(n));
      if (pnl && state.lbProfit) {
        if (pnl.dataset.twxOrigPnl === undefined) pnl.dataset.twxOrigPnl = pnl.textContent || '';
        write(pnl, state.lbProfit);
      }
      const cnt = leaves.find((n) => /\d+\s+trades?/i.test(norm(n)));
      if (cnt && state.lbTrades) {
        if (cnt.dataset.twxOrigCnt === undefined) cnt.dataset.twxOrigCnt = cnt.textContent || '';
        write(cnt, `${state.lbTrades} trades today`);
      }
      if (state.flagCode) {
        const fl = row.querySelector(SEL.flag);
        if (fl) {
          const cur = [...fl.classList].find((c) => /^fi-[a-z]{2}$/.test(c));
          if (cur && cur !== 'fi-' + state.flagCode.toLowerCase()) {
            if (!fl.dataset.twxOrig) fl.dataset.twxOrig = cur;
            fl.classList.replace(cur, 'fi-' + state.flagCode.toLowerCase());
          }
        }
      }
      if (state.lbAvatar) {
        const av = row.querySelector('img');
        if (av) {
          if (av.dataset.twxOrigSrc === undefined) av.dataset.twxOrigSrc = av.src;
          if (av.src !== state.lbAvatar) av.src = state.lbAvatar;
        }
      }
    });
  }

  /* ---------------------------------------------------------------- trades */
  function tradesList() {
    const first = [...document.querySelectorAll(SEL.row)]
      .find((r) => !isOwn(r) && !r.hasAttribute('data-twx-fake') && r.children.length >= 2);
    if (!first) return null;
    let box = first.parentElement;
    for (let i = 0; i < 4 && box && box.children.length < 2; i++) box = box.parentElement;
    return box;
  }

  function buildFakeRow(tx) {
    const box = tradesList();
    const tpl = box && [...box.children].find((c) => !c.hasAttribute('data-twx-fake'));
    let row;
    if (tpl) {
      row = tpl.cloneNode(true);
      row.querySelectorAll('[data-twix-badge]').forEach((b) => b.remove());
      const leaves = [...row.querySelectorAll('span, b, strong, p, div')].filter((n) => n.children.length === 0);
      const seq = [tx.type, tx.formattedAmount, tx.customDate, tx.status];
      leaves.slice(0, seq.length).forEach((n, i) => { n.textContent = seq[i]; });
    } else {
      row = document.createElement('div');
      row.innerHTML = `<b>${tx.type}</b> <b>${tx.formattedAmount}</b> <span>${tx.customDate}</span> <span>${tx.status}</span>`;
    }
    row.setAttribute('data-twx-fake', '1');
    row.dataset.txId = tx.id;
    return row;
  }

  function applyTrades() {
    const list = tradesList();
    if (!list) return;
    const stored = readTx();
    list.querySelectorAll('[data-twx-fake]').forEach((n) => n.remove());
    stored.forEach((tx) => list.prepend(buildFakeRow(tx)));
  }

  /* ------------------------------------------------------------- decorate */
  const decorate = guarded(() => {
    captureNative();
    applyMode();
    applyFlags();
    applyBoard();
    applyTrades();
  });

  /* ----------------------------------------------------------- observation */
  let timer = 0;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(decorate, DEBOUNCE); };

  observer = new MutationObserver((recs) => {
    for (const r of recs) {
      const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (isOwn(t)) continue;
      schedule();
      return;
    }
  });

  /* -------------------------------------------------------------------- ui */
  host = document.createElement('div');
  host.id = 'twx-kit-host';
  host.style.cssText = `position:fixed;inset:0;z-index:${HOST_Z};pointer-events:none`;

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .sheet {
        position:absolute; top:0; right:0; height:100%; width:340px; max-width:92vw;
        background:#101219; color:#e6e8ef; border-left:1px solid #23262f;
        font:12px/1.5 ui-sans-serif, system-ui, sans-serif; padding:14px;
        display:flex; flex-direction:column; gap:11px; overflow-y:auto;
        transform:translateX(102%); transition:transform .18s ease; pointer-events:auto;
      }
      .sheet[data-open="1"] { transform:none; }
      h1 { margin:0; font-size:11px; letter-spacing:.1em; text-transform:uppercase; color:#8d93a5; }
      h2 { margin:6px 0 0; font-size:10px; letter-spacing:.09em; text-transform:uppercase; color:#6f7484; }
      .row { display:flex; gap:6px; align-items:center; justify-content:space-between; }
      button,input,select { font:inherit; }
      button { cursor:pointer; border-radius:7px; border:1px solid #2c303b; background:#1a1d26; color:#dfe2ea; padding:5px 9px; }
      button:hover { border-color:#8357ff; }
      button[data-on="1"] { background:#8357ff; border-color:#8357ff; color:#fff; }
      input,select { width:100%; border-radius:7px; border:1px solid #2c303b; background:#0b0d13; color:#e6e8ef; padding:5px 7px; }
      .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:6px; }
      .foot { margin-top:auto; display:flex; gap:6px; }
      .foot button { flex:1; }
      .hint { margin:2px 0 0; color:#6f7484; font-size:10px; }
      .lock { padding:5px 7px; border-radius:7px; background:#2a1d10; color:#e9b872; font-size:10px; }
    </style>
    <aside class="sheet">
      <h1>twx profile kit</h1>
      <div class="lock" hidden>Unlicensed — enter key to unlock. <b>Buy on WhatsApp</b></div>

      <h2>Mode</h2>
      <div class="row"><span>Demo shown as Live</span><button data-k="masquerade">Masq</button></div>
      <div class="grid2">
        <input data-f="liveBalance" placeholder="live balance">
        <input data-f="demoBalance" placeholder="demo balance">
      </div>
      <div class="row">
        <button data-act="swap">Swap</button>
        <button data-act="capture">Capture</button>
      </div>

      <h2>Identity</h2>
      <input data-f="flagCode" maxlength="2" placeholder="flag: us">
      <input data-f="lbName" placeholder="display name">
      <input data-f="lbAvatar" placeholder="avatar url">
      <div class="row"><span>Board badge</span><button data-k="boardBadge">Badge</button></div>

      <h2>Leaderboard #1</h2>
      <div class="grid2">
        <input data-f="lbProfit" placeholder="+$1,240.00">
        <input data-f="lbTrades" placeholder="142">
      </div>

      <h2>Fake transaction</h2>
      <div class="grid2">
        <select data-f2="type"><option>Deposit</option><option>Withdraw</option></select>
        <input data-f2="amount" placeholder="180.00">
      </div>
      <div class="grid2">
        <select data-f2="method"><option>Easypaisa</option><option>USDT (BEP-20)</option><option>Jazzcash</option><option>Binance Pay</option></select>
        <select data-f2="status"><option>Successed</option><option>Processing</option><option>Failed</option></select>
      </div>
      <div class="row">
        <button data-act="addTx">Add row</button>
        <button data-act="clearTx">Clear rows</button>
      </div>

      <h2>License</h2>
      <input data-f="key" placeholder="BC-XXXX-XXXX">
      <div class="row"><button data-act="scan">Scan console</button><button data-act="reset">Reset all</button></div>

      <div class="foot">
        <button data-act="native">Real Tournaments</button>
        <button data-act="close">Close</button>
      </div>
    </aside>`;

  const sheet = shadow.querySelector('.sheet');
  const draft = { type: 'Deposit', amount: '', method: 'Easypaisa', status: 'Successed' };

  panel = {
    open() { sheet.dataset.open = '1'; this.sync(); },
    close() { sheet.dataset.open = '0'; },
    toggle() { sheet.dataset.open === '1' ? this.close() : this.open(); },
    sync() {
      sheet.querySelectorAll('[data-k]').forEach((b) => { b.dataset.on = state[b.dataset.k] ? '1' : '0'; });
      sheet.querySelectorAll('[data-f]').forEach((i) => {
        const v = state[i.dataset.f] || '';
        if (document.activeElement !== i && i.value !== v) i.value = v;
      });
      sheet.querySelector('.lock').hidden = KEY_RE.test(state.key || '');
    },
  };

  sheet.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.k) { setState(btn.dataset.k, !state[btn.dataset.k]); panel.sync(); return decorate(); }

    switch (btn.dataset.act) {
      case 'swap': {
        const l = state.liveBalance;
        setState('liveBalance', state.demoBalance);
        setState('demoBalance', l);
        panel.sync();
        return decorate();
      }
      case 'capture': return decorate();
      case 'scan': return scan();
      case 'addTx': {
        const amt = parseFloat(draft.amount);
        if (!amt) return;
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const list = readTx();
        list.unshift({
          id: 'twx-' + Math.random().toString(36).slice(2, 10),
          type: draft.type,
          rawAmount: amt,
          formattedAmount: (draft.type === 'Deposit' ? '+$' : '-$') + amt.toFixed(2),
          method: draft.method,
          status: draft.status,
          customDate: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
        });
        writeTx(list);
        draft.amount = '';
        sheet.querySelector('[data-f2="amount"]').value = '';
        return decorate();
      }
      case 'clearTx': { writeTx([]); return decorate(); }
      case 'reset': {
        Object.keys(DEFAULTS).forEach((k) => localStorage.removeItem(NS + k));
        localStorage.removeItem(txKey);
        state = readState();
        panel.sync();
        return decorate();
      }
      case 'native': {
        const t = [...document.querySelectorAll(SEL.nav)].find((b) => LABEL.tournaments.test(norm(b)));
        panel.close();
        if (t) replay(t);
        return;
      }
      case 'close': return panel.close();
    }
  });

  sheet.addEventListener('input', (e) => {
    const f = e.target.dataset.f;
    const f2 = e.target.dataset.f2;
    if (f) {
      setState(f, e.target.value.replace(f === 'flagCode' ? /[^a-z]/gi : /[^\d.,$+\-a-z:/._]/gi, ''));
      if (['flagCode', 'lbName', 'lbProfit', 'lbTrades', 'lbAvatar', 'key'].includes(f)) decorate();
      return;
    }
    if (f2) draft[f2] = e.target.value;
  });

  /* --------------------------------------------------------------- nav hook */
  let synthetic = false;
  function replay(btn) {
    synthetic = true;
    try { btn.click(); }
    finally { queueMicrotask(() => { synthetic = false; }); }
  }
  function onNavClick(event) {
    if (synthetic || event.__twx) return;
    const btn = event.target instanceof Element ? event.target.closest(SEL.nav) : null;
    if (!btn || isOwn(btn)) return;
    const label = norm(btn);
    const kind = LABEL.tournaments.test(label) ? 'tournaments'
      : LABEL.more.test(label) ? 'more'
      : LABEL.leaderboard.test(label) ? 'leaderboard'
      : LABEL.trades.test(label) ? 'trades' : null;
    if (!kind) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (kind === 'tournaments') panel.toggle(); else panel.open();
  }

  const onKey = (e) => {
    if (e.altKey === HOTKEY.alt && e.shiftKey === HOTKEY.shift && e.code === HOTKEY.code) {
      e.preventDefault();
      panel.toggle();
    }
    if (e.key === 'Escape' && sheet.dataset.open === '1') panel.close();
  };

  /* ------------------------------------------------------------------ scan */
  function scan() {
    const out = { nav: [], modes: [], money: [], flags: [], rows: [], lists: [] };
    document.querySelectorAll(SEL.nav).forEach((el) => {
      if (isOwn(el)) return;
      const l = norm(el);
      const k = Object.keys(LABEL).find((x) => LABEL[x].test(l));
      if (k) out.nav.push({ label: l, kind: k, path: cssPath(el) });
    });
    const lab = modeLabel();
    if (lab) out.modes.push({ text: norm(lab), path: cssPath(lab) });
    balanceNodes().slice(0, 20).forEach((el, i) => out.money.push({ rank: i, text: norm(el), path: cssPath(el) }));
    document.querySelectorAll(SEL.flag).forEach((el) => {
      if (isOwn(el)) return;
      out.flags.push({ text: norm(el), verdict: flagAllowed(el) ? 'ALLOW' : (inAssetMenu(el) ? 'DENY:pair' : 'DENY:scope'), path: cssPath(el) });
    });
    lbRows().forEach((r) => out.rows.push({ text: norm(r).slice(0, 80), path: cssPath(r) }));
    const tl = tradesList();
    if (tl) out.lists.push({ children: tl.children.length, path: cssPath(tl) });

    console.group('%c[twx scan] ' + route(), 'color:#8357ff;font-weight:bold');
    Object.entries(out).forEach(([k, v]) => { if (v.length) console.table(v); });
    console.log('state', { ...state }, 'tx', readTx().length);
    console.groupEnd();
  }

  /* ------------------------------------------------------------------- api */
  const api = {
    get state() { return { ...state }; },
    get tx() { return readTx(); },
    set(k, v) { setState(k, v); decorate(); },
    scan, refresh: decorate,
    open: () => panel.open(), close: () => panel.close(),
    destroy,
  };

  /* ------------------------------------------------------------------ boot */
  document.documentElement.appendChild(host);
  document.addEventListener('click', onNavClick, true);
  document.addEventListener('keydown', onKey, true);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  decorate();

  /* ---------------------------------------------------------------- teardown */
  function destroy() {
    clearTimeout(timer);
    observer.disconnect();
    document.removeEventListener('click', onNavClick, true);
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('popstate', onRoute);
    history.pushState = push;
    history.replaceState = replace;
    HTMLCanvasElement.prototype.getContext = origGetContext;

    document.querySelectorAll('[data-twix-badge], [data-twix-fake]').forEach((el) => el.remove());
    document.querySelectorAll('[data-twix-orig]').forEach((f) => {
      const o = f.dataset.twxOrig;
      const c = [...f.classList].find((x) => /^fi-[a-z]{2}$/.test(x));
      if (o && c) f.classList.replace(c, o);
      delete f.dataset.twxOrig;
    });
    document.querySelectorAll('[data-twix-orig-name]').forEach((n) => { n.textContent = n.dataset.twxOrigName; });
    document.querySelectorAll('[data-twix-orig-pnl]').forEach((n) => { n.textContent = n.dataset.twxOrigPnl; });
    document.querySelectorAll('[data-twix-orig-cnt]').forEach((n) => { n.textContent = n.dataset.twxOrigCnt; });
    document.querySelectorAll('[data-twix-orig-src]').forEach((i) => { i.src = i.dataset.twxOrigSrc; });

    host.remove();
    if (window.__TWX_KIT__ === api) delete window.__TWX_KIT__;
  }

  window.__TWX_KIT__ = api;
})();