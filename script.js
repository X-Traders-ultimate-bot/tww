/* ============================================================================
 * twx-kit — client-side UI kit for tradowix.com/trading + /trades
 * Entry: native "Tournaments" control. No floating button.
 * ==========================================================================*/
(() => {
  'use strict';

  if (window.__TWX_KIT__) { try { window.__TWX_KIT__.destroy(); } catch (_) {} }

  const NS       = 'twx_';
  const HOST_Z   = 2147483001;
  const DEBOUNCE = 120;
  const HOTKEY   = { alt: true, shift: true, code: 'KeyZ' };

  const SEL = {
    nav       : 'button, a, [role="button"], [role="tab"], [role="menuitem"]',
    header    : 'header, [data-app-header], [role="banner"]',
    row       : '[data-rank], tr, li',
    accountPop: '[role="dialog"], [role="menu"], [data-radix-popper-content-wrapper]',
    flag      : 'span.fi, .fi, [class*="fi-"]',
    profile   : '[data-profile], [data-user-card], [aria-label*="profile" i]',
  };

  const LABEL = {
    tournaments: /^tournaments?$/i,
    more       : /^(more|menu)$/i,
    leaderboard: /^(leaderboard|ranking|top traders)$/i,
    trades     : /^(trades?|history|trades? history|trading history)$/i,
  };

  const PAYOUT = /(^\s*\+)|(%\s*$)/;
  // Matches both "10,000.00" and spaced digits like "1 0 , 0 0 0 . 0 0"
  const MONEY_NUM = /^-?\$?\s*(?:\d\s*){1,3}(?:,\s*(?:\d\s*){3})*(?:\.\s*(?:\d\s*){1,2})?$/;
  const RANK      = /^#?\s?\d{1,4}$/;

  const DEFAULTS = {
    masquerade  : false,
    boardBadge  : true,
    flagCode    : '',
    liveBalance : '',
    demoBalance : '',
  };

  let host = null;
  let observer = null;
  let panel = null;
  let timer = 0;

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

  const isOwn = (n) => !!n && !!host && (n === host || host.contains(n) || n.getRootNode?.() !== document);
  const norm  = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

  function cleanBalanceText(el) {
    const raw = norm(el).replace(/\b(demo|live|real)\b/gi, '').trim();
    if (!raw || PAYOUT.test(raw)) return '';
    // Collapse accidental spaces inside numbers: "1 0 , 0 0 0 . 0 0" -> "10,000.00"
    const compact = raw.replace(/\s+/g, '');
    return MONEY_NUM.test(raw) || /^-?\$?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?$/.test(compact) ? compact : '';
  }

  function write(el, value) {
    if (!el || isOwn(el) || el.textContent === value) return false;
    el.textContent = value;
    return true;
  }

  function cssPath(el) {
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1 && parts.length < 8) {
      if (n.id) { parts.unshift(`${n.tagName.toLowerCase()}#${n.id}`); break; }
      let seg = n.tagName.toLowerCase();
      const cls = [...n.classList].filter((c) => !/^fi-/.test(c)).slice(0, 2);
      if (cls.length) seg += '.' + cls.join('.');
      parts.unshift(seg);
      n = n.parentElement;
    }
    return parts.join(' > ');
  }

  let busy = false;
  function guarded(fn) {
    return (...args) => {
      if (busy) return;
      busy = true;
      try { fn(...args); }
      finally { if (observer) observer.takeRecords(); busy = false; }
    };
  }

  const push    = history.pushState;
  const replace = history.replaceState;
  const route   = () => location.pathname.replace(/\/+$/, '') || '/';
  const onRoute = guarded(() => { panel && panel.sync(); decorate(); });

  history.pushState    = function (...a) { const r = push.apply(this, a);    onRoute(); return r; };
  history.replaceState = function (...a) { const r = replace.apply(this, a); onRoute(); return r; };
  addEventListener('popstate', onRoute);

  /* ---------------------------------------------------------------- flags */
  function isPairFlag(flag) {
    const hostEl = flag.closest('button, [role="tab"], [role="listbox"], [role="dialog"]');
    if (!hostEl) return false;
    const t = norm(hostEl);
    if (/\b[A-Z]{3}\s*\/\s*[A-Z]{3}\b/i.test(t)) return true;
    if (/(otc|select asset|currency pair|forex|crypto|stocks|commodit|indices)/i.test(t)) return true;
    return false;
  }

  function flagAllowed(flag) {
    if (isPairFlag(flag)) return false;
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
  function headerScopes() {
    const out = [];
    const add = (el) => { if (el && !isOwn(el) && !out.includes(el)) out.push(el); };
    add(document.querySelector(SEL.header));
    document.querySelectorAll(SEL.accountPop).forEach((el) => {
      const t = (el.textContent || '').toLowerCase();
      if (/\b(demo|live)\b/.test(t) || /\$\s*\d/.test(t)) add(el);
    });
    return out;
  }

  function modeLabel() {
    for (const scope of headerScopes()) {
      for (const el of scope.querySelectorAll('span, div, p, button')) {
        if (isOwn(el) || el.children.length > 1) continue;
        if (/^(demo|live)$/i.test(norm(el))) return el;
      }
    }
    return null;
  }

  function balanceCandidates() {
    const found = [];
    for (const scope of headerScopes()) {
      for (const el of scope.querySelectorAll('button, span, div, p, b, strong')) {
        if (isOwn(el)) continue;
        // Skip trade amount controls ("1 $", "SWITCH", "HIGHER", "LOWER")
        if (/switch|higher|lower/i.test(norm(el))) continue;
        const val = cleanBalanceText(el);
        if (!val) continue;
        const hasCurrency = /^\$/.test(val) || /\$\s*\d/.test(norm(el));
        if (!hasCurrency) continue;
        const leafBias = el.children.length <= 2 ? 1 : 0;
        found.push({ el, val, score: leafBias + (el.tagName === 'BUTTON' ? 0.5 : 0) });
      }
    }
    found.sort((a, b) => b.score - a.score);
    return found;
  }

  function writeBalanceValue(targetVal) {
    if (!targetVal) return;
    const formatted = /^\$/.test(targetVal) ? targetVal : `$${targetVal}`;
    const cands = balanceCandidates();
    if (!cands.length) return;

    // Prefer a child text node containing digits/spaces so we don't wipe "Demo"/"Live" child spans
    const topBtn = cands[0].el.tagName === 'BUTTON' ? cands[0].el : cands[0].el.closest('button');
    if (topBtn) {
      const numLeaf = [...topBtn.querySelectorAll('span, b, strong, div')].find((n) => {
        if (isOwn(n) || n.children.length > 0) return false;
        const txt = norm(n);
        return /\d/.test(txt) && !/^(demo|live|\$)$/i.test(txt);
      });
      if (numLeaf) {
        write(numLeaf, formatted.replace(/^\$/, ''));
        return;
      }
    }
    write(cands[0].el, formatted);
  }

  function captureNativeBalance() {
    if (state.masquerade) return;
    const label = modeLabel();
    const modeStr = (label?.dataset.twxOrig || norm(label) || '').toLowerCase();
    const key = modeStr === 'live' ? 'liveBalance' : 'demoBalance';
    const val = balanceCandidates()[0]?.val || '';
    if (val && val !== state[key]) setState(key, val);
  }

  function applyMode() {
    const label = modeLabel();
    if (label) {
      const raw = (label.dataset.twxOrig || norm(label)).toLowerCase();
      if (raw === 'demo' || raw === 'live') label.dataset.twxOrig = raw;
      const real = label.dataset.twxOrig === 'live' ? 'Live' : 'Demo';
      write(label, state.masquerade ? 'Live' : real);
    }
    if (!state.masquerade) return;
    const target = state.liveBalance || state.demoBalance;
    if (target) writeBalanceValue(target);
  }

  /* ---------------------------------------------------------- leaderboard */
  function decorateBoard() {
    document.querySelectorAll(SEL.row).forEach((row) => {
      if (isOwn(row) || row.children.length < 2) return;
      const rank = [...row.querySelectorAll('b, strong, span')].find((n) => RANK.test(norm(n)));
      if (!rank) return;
      const badge = row.querySelector('[data-twx-badge]');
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
        <input data-f="flagCode" maxlength="2" placeholder="pk">
        <p class="hint">Leaderboard & profile only. Pair flags untouched.</p>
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
      case 'native': {
        const target = [...document.querySelectorAll(SEL.nav)].find((b) => LABEL.tournaments.test(norm(b)));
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

  document.documentElement.appendChild(host);
  document.addEventListener('click', onNavClick, true);
  document.addEventListener('keydown', onKey, true);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  decorate();

  function destroy() {
    clearTimeout(timer);
    if (observer) observer.disconnect();
    document.removeEventListener('click', onNavClick, true);
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('popstate', onRoute);
    history.pushState = push;
    history.replaceState = replace;
    document.querySelectorAll('[data-twx-badge]').forEach((el) => el.remove());
    document.querySelectorAll('[data-twx-orig]').forEach((flag) => {
      const orig = flag.dataset.twxOrig;
      const cur = [...flag.classList].find((c) => /^fi-[a-z]{2}$/.test(c));
      if (orig && cur && cur !== orig) flag.classList.replace(cur, orig);
      delete flag.dataset.twxOrig;
    });
    if (host) host.remove();
    if (window.__TWX_KIT__ === api) delete window.__TWX_KIT__;
  }

  const api = {
    get state() { return { ...state }; },
    set(key, value) { setState(key, value); decorate(); },
    refresh: decorate,
    open: () => panel.open(),
    close: () => panel.close(),
    destroy,
  };

  window.__TWX_KIT__ = api;
})();
