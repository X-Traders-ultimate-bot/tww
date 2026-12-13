/* ============================================================================
 * twx-kit — client-side UI kit for tradowix.com/trading + /trades
 * Entry: native "Tournaments" control. No floating button.
 * Verify any selector on the live page with:  __TWX_KIT__.scan()
 * Teardown:                                  __TWX_KIT__.destroy()
 * ==========================================================================*/
(() => {
  'use strict';

  if (window.__TWX_KIT__) { try { window.__TWX_KIT__.destroy(); } catch (_) {} }

  /* ---------------------------------------------------------------- config */
  const NS       = 'twx_';
  const HOST_Z   = 2147483001;
  const DEBOUNCE = 120;
  const HOTKEY   = { alt: true, shift: true, code: 'KeyZ' };

  const SEL = {
    nav       : 'button, a, [role="button"], [role="tab"], [role="menuitem"]',
    header    : 'header, [data-app-header], [role="banner"]',
    row       : '[data-rank], tr, li',
    accountPop: '[role="dialog"], [role="menu"], [data-radix-popper-content-wrapper]',
    assetMenu : '[role="listbox"], [data-radix-popper-content-wrapper], [role="dialog"]',
    flag      : 'span.fi, .fi, [class*="fi-"]',
    profile   : '[data-profile], [data-user-card], [aria-label*="profile" i]',
  };

  const LABEL = {
    tournaments: /^tournaments?$/i,
    more       : /^(more|menu)$/i,
    leaderboard: /^(leaderboard|top traders|ranking)$/i,
    trades     : /^(trades?|trades? history|trading history|history)$/i,
  };

  // "+" prefix or "%" suffix => payout / win-profit chip. Never a balance.
  const PAYOUT = /(^\s*\+)|(%\s*$)/;
  // Leading minus allowed (-$10.00, -10.00). Leading "+" is filtered by PAYOUT.
  const MONEY  = /^(?:-\s?)?\$?\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?$/;
  const RANK   = /^#?\s?\d{1,4}$/;

  const DEFAULTS = {
    masquerade  : false,
    boardBadge  : true,
    flagCode    : '',
    liveBalance : '',
    demoBalance : '',
  };

  /* ------------------------------------------- forward refs (TDZ-safe) */
  let host = null;
  let observer = null;
  let panel = null;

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

  function setState(key, value) {
    localStorage.setItem(NS + key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
    state = readState();
  }

  function clearState() {
    Object.keys(DEFAULTS).forEach((k) => localStorage.removeItem(NS + k));
  }

  /* ------------------------------------------------------------- dom utils */
  const isOwn = (n) => !!n && !!host && (n === host || n.getRootNode?.() !== document);
  const norm  = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
  const isPayout = (el) => PAYOUT.test(norm(el));
  const isMoney  = (el) => MONEY.test(norm(el)) && !isPayout(el);

  function write(el, value) {
    if (!el || el.textContent === value) return false;
    el.textContent = value;
    return true;
  }

  function cssPath(el) {
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1 && parts.length < 9) {
      if (n.id) { parts.unshift(`${n.tagName.toLowerCase()}#${n.id}`); break; }
      let seg = n.tagName.toLowerCase();
      const cls = [...n.classList].filter((c) => !/^fi-/.test(c)).slice(0, 2);
      if (cls.length) seg += '.' + cls.join('.');
      const parent = n.parentElement;
      if (parent) seg += `:nth-child(${[...parent.children].indexOf(n) + 1})`;
      parts.unshift(seg);
      n = n.parentElement;
    }
    return parts.join(' > ');
  }

  /* -------------------------------------------------------- re-entry guard */
  let busy = false;
  function guarded(fn) {
    return (...args) => {
      if (busy) return;
      busy = true;
      try { fn(...args); }
      finally { if (observer) observer.takeRecords(); busy = false; }
    };
  }

  /* -------------------------------------------------------------- routing */
  const push    = history.pushState;
  const replace = history.replaceState;
  const route   = () => location.pathname.replace(/\/+$/, '') || '/';

  const onRoute = guarded(() => { panel && panel.sync(); decorate(); });

  history.pushState    = function (...a) { const r = push.apply(this, a);    onRoute(); return r; };
  history.replaceState = function (...a) { const r = replace.apply(this, a); onRoute(); return r; };
  addEventListener('popstate', onRoute);

  /* ---------------------------------------------------------------- flags */
  function inAssetMenu(flag) {
    const box = flag.closest(SEL.assetMenu);
    if (!box) return false;
    return /(select asset|currency pair|otc|forex|crypto|stocks|commodit|indices)/i.test(box.textContent || '');
  }

  function flagAllowed(flag) {
    if (inAssetMenu(flag)) return false;              // deny-first, always wins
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
    document.querySelectorAll(SEL.flag).forEach((flag) => {
      if (isOwn(flag)) return;
      const cur = [...flag.classList].find((c) => /^fi-[a-z]{2}$/.test(c));
      if (!cur) return;

      if (!code || !flagAllowed(flag)) {
        const orig = flag.dataset.twxOrig;
        if (orig && cur !== orig) flag.classList.replace(cur, orig);
        return;
      }
      if (!flag.dataset.twxOrig) flag.dataset.twxOrig = cur;
      if (cur !== 'fi-' + code) flag.classList.replace(cur, 'fi-' + code);
    });
  }

  /* ----------------------------------------------------------------- mode */
  /* Identity scopes, widest-to-narrowest: header first, then any account
     switcher / top-bar popup that actually carries a mode word or a value. */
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
    for (const scope of modeScopes()) {
      for (const el of scope.querySelectorAll('span, div, p, button')) {
        if (isOwn(el) || el.children.length > 1) continue;
        if (/^(demo|live)$/i.test(norm(el))) return el;
      }
    }
    return null;
  }

  function scoreBalance(el, scope) {
    let score = 0;
    if (scope === document.querySelector(SEL.header)) score += 3;          // header wins
    const ctx = (el.closest('header, section, [data-app-header]')?.textContent || '').toLowerCase();
    if (/\b(balance|equity|wallet)\b/.test(ctx)) score += 2;
    if (el.closest(SEL.row)) score -= 1;                                   // trade rows lose
    score -= Math.min(el.querySelectorAll('*').length, 5) * 0.1;           // leaf nodes win
    return score;
  }

  function balanceNodes() {
    const scored = [];
    for (const scope of modeScopes()) {
      for (const el of scope.querySelectorAll('span, div, p, b, strong')) {
        if (isOwn(el) || el.children.length > 1) continue;
        if (!isMoney(el)) continue;
        scored.push([scoreBalance(el, scope), el]);
      }
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.map(([, el]) => el);
  }

  function captureNativeBalance() {
    if (state.masquerade) return;
    const label = modeLabel();
    const real = (label?.dataset.twxOrigLabel || norm(label)).toLowerCase() === 'live'
      ? 'liveBalance' : 'demoBalance';
    const value = norm(balanceNodes()[0]);
    if (value && value !== state[real]) setState(real, value);
  }

  function applyMode() {
    const label = modeLabel();
    if (label) {
      const raw = (label.dataset.twxOrigLabel || norm(label)).toLowerCase();
      if (raw === 'demo' || raw === 'live') label.dataset.twxOrigLabel = raw;
      const real = label.dataset.twxOrigLabel === 'live' ? 'Live' : 'Demo';
      write(label, state.masquerade ? 'Live' : real);   // icon/badge nodes untouched
    }
    if (!state.masquerade) return;
    const target = state.liveBalance;
    if (!target) return;
    const node = balanceNodes()[0];
    if (node) write(node, target);
  }

  /* ---------------------------------------------------------- board/trades */
  function decorateBoard() {
    document.querySelectorAll(SEL.row).forEach((row) => {
      if (isOwn(row) || row.children.length < 2) return;
      const rank = [...row.querySelectorAll('b, strong, span')].find((n) => RANK.test(norm(n)));
      if (!rank) return;
      const badge = row.querySelector('[data-twix-badge]');
      if (!state.boardBadge) { if (badge) badge.remove(); return; }
      if (badge) return;
      const el = document.createElement('i');
      el.dataset.twxBadge = '1';
      el.textContent = 'LIVE';
      el.style.cssText =
        'font-style:normal;font-size:9px;line-height:1;padding:2px 4px;border-radius:4px;' +
        'margin-left:6px;background:rgba(131,87,255,.14);color:#8357ff;vertical-align:middle';
      rank.after(el);
    });
  }

  const decorate = guarded(() => {
    captureNativeBalance();
    applyMode();
    applyFlags();
    decorateBoard();
  });

  /* ------------------------------------------------------------ observation */
  let timer = 0;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(decorate, DEBOUNCE); };

  observer = new MutationObserver((records) => {
    for (const r of records) {
      const target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (isOwn(target)) continue;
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
        position: absolute; top: 0; right: 0; height: 100%; width: 320px; max-width: 88vw;
        background: #12141b; color: #e6e8ef; border-left: 1px solid #23262f;
        font: 13px/1.45 ui-sans-serif, system-ui, sans-serif; padding: 16px;
        display: flex; flex-direction: column; gap: 13px; overflow-y: auto;
        transform: translateX(102%); transition: transform .18s ease; pointer-events: auto;
      }
      .sheet[data-open="1"] { transform: none; }
      h1 { margin: 0; font-size: 12px; letter-spacing: .09em; text-transform: uppercase; color: #8d93a5; }
      .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .row span { color: #c8ccd8; }
      button, input { font: inherit; }
      button { cursor: pointer; border-radius: 7px; border: 1px solid #2c303b; background: #1a1d26; color: #dfe2ea; padding: 6px 10px; }
      button:hover { border-color: #8357ff; }
      button[data-on="1"] { background: #8357ff; border-color: #8357ff; color: #fff; }
      input { width: 100%; border-radius: 7px; border: 1px solid #2c303b; background: #0e1016; color: #e6e8ef; padding: 6px 8px; }
      .hint { margin: 4px 0 0; color: #6f7484; font-size: 11px; }
      .foot { margin-top: auto; display: flex; gap: 8px; }
      .foot button { flex: 1; }
    </style>
    <aside class="sheet">
      <h1>twx-kit</h1>
      <div class="row"><span>Demo shown as Live</span><button data-k="masquerade">Masquerade</button></div>
      <div class="row"><span>Leaderboard badge</span><button data-k="boardBadge">Badge</button></div>
      <div>
        <div class="row"><span>Live balance</span></div>
        <input data-f="liveBalance" inputmode="decimal" placeholder="1,204.30">
      </div>
      <div>
        <div class="row"><span>Demo balance</span></div>
        <input data-f="demoBalance" inputmode="decimal" placeholder="10,000.00">
      </div>
      <div class="row">
        <button data-act="swap">Swap</button>
        <button data-act="capture">Capture native</button>
      </div>
      <div>
        <div class="row"><span>Identity flag</span></div>
        <input data-f="flagCode" maxlength="2" placeholder="us">
        <p class="hint">Leaderboard, profile, header only. Pair menus excluded.</p>
      </div>
      <div class="row">
        <button data-act="scan">Scan console</button>
      </div>
      <div class="foot">
        <button data-act="native">Real Tournaments</button>
        <button data-act="close">Close</button>
      </div>
    </aside>`;

  const sheet = shadow.querySelector('.sheet');

  panel = {
    open()   { sheet.dataset.open = '1'; this.sync(); },
    close()  { sheet.dataset.open = '0'; },
    toggle() { sheet.dataset.open === '1' ? this.close() : this.open(); },
    sync() {
      sheet.querySelectorAll('[data-k]').forEach((b) => { b.dataset.on = state[b.dataset.k] ? '1' : '0'; });
      sheet.querySelectorAll('[data-f]').forEach((i) => {
        const v = state[i.dataset.f] || '';
        if (document.activeElement !== i && i.value !== v) i.value = v;
      });
    },
  };

  sheet.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    if (btn.dataset.k) {
      setState(btn.dataset.k, !state[btn.dataset.k]);
      panel.sync();
      return decorate();
    }

    switch (btn.dataset.act) {
      case 'swap': {
        const live = state.liveBalance;
        setState('liveBalance', state.demoBalance);
        setState('demoBalance', live);
        panel.sync();
        return decorate();
      }
      case 'capture': return decorate();
      case 'scan':    return scan();
      case 'native': {
        const target = [...document.querySelectorAll(SEL.nav)]
          .find((b) => LABEL.tournaments.test(norm(b)));
        panel.close();
        if (target) replay(target);
        return;
      }
      case 'close': return panel.close();
    }
  });

  sheet.addEventListener('input', (e) => {
    const f = e.target.dataset.f;
    if (!f) return;
    setState(f, e.target.value.replace(/[^\d.,a-z-]/gi, ''));
    if (f === 'flagCode') decorate();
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
      : LABEL.more.test(label)        ? 'more'
      : LABEL.leaderboard.test(label) ? 'leaderboard'
      : LABEL.trades.test(label)      ? 'trades'
      : null;
    if (!kind) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    if (kind === 'tournaments') panel.toggle();
    else panel.open();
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
    const nav = [], modes = [], money = [], flags = [], rows = [];

    document.querySelectorAll(SEL.nav).forEach((el) => {
      if (isOwn(el)) return;
      const label = norm(el);
      const kind = Object.keys(LABEL).find((k) => LABEL[k].test(label)) || '';
      if (kind) nav.push({ label, kind, path: cssPath(el) });
    });

    const label = modeLabel();
    if (label) modes.push({ text: norm(label), path: cssPath(label) });

    balanceNodes().slice(0, 20).forEach((el, i) => money.push({ rank: i, text: norm(el), path: cssPath(el) }));

    document.querySelectorAll(SEL.flag).forEach((el) => {
      if (isOwn(el)) return;
      flags.push({
        text: norm(el),
        verdict: flagAllowed(el) ? 'ALLOW' : (inAssetMenu(el) ? 'DENY:pair' : 'DENY:scope'),
        path: cssPath(el),
      });
    });

    document.querySelectorAll(SEL.row).forEach((el) => {
      if (isOwn(el) || el.children.length < 2) return;
      rows.push({ text: norm(el).slice(0, 90), path: cssPath(el) });
    });

    console.group('%c[twx scan] ' + route(), 'color:#8357ff;font-weight:bold');
    console.table(nav.slice(0, 30));
    console.table(modes.slice(0, 10));
    console.table(money);
    console.table(flags.slice(0, 60));
    console.table(rows.slice(0, 40));
    console.log('state', { ...state });
    console.groupEnd();
  }

  /* ------------------------------------------------------------------- api */
  const api = {
    get state() { return { ...state }; },
    set(key, value) { setState(key, value); decorate(); },
    scan,
    refresh: decorate,
    open: () => panel.open(),
    close: () => panel.close(),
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

    history.pushState    = push;
    history.replaceState = replace;

    document.querySelectorAll('[data-twix-badge]').forEach((el) => el.remove());

    document.querySelectorAll('[data-twix-orig]').forEach((flag) => {
      const orig = flag.dataset.twxOrig;
      const cur = [...flag.classList].find((c) => /^fi-[a-z]{2}$/.test(c));
      if (orig && cur) flag.classList.replace(cur, orig);
      delete flag.dataset.twxOrig;
    });

    host.remove();
    if (window.__TWX_KIT__ === api) delete window.__TWX_KIT__;
  }

  window.__TWX_KIT__ = api;
})();