/* ============================================================
   TradoWix Terminal Kit  v1.0.0
   Scope: https://tradowix.com/trading  (authenticated only)
   Namespace: __twx  |  No network calls
   ============================================================ */
(function () {
  'use strict';

  if (window.__twx) { window.__twx.toggle(); return; }

  var VERSION = '1.0.0';
  var P = 'twx_';

  /* ---------------- storage (null-safe) ---------------- */
  function read(k, d) { try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function drop(k) { try { localStorage.removeItem(P + k); } catch (e) {} }

  /* ---------------- state ---------------- */
  var S = {
    alive: true, busy: false, visible: false, pend: false,
    on: {}, map: {}, txns: [], stats: {}, ident: {},
    balance: null, lic: null, pickSlot: null,
    obs: null, host: null, root: null, navHooked: false
  };

  function load() {
    S.on      = read('on', { live: false, wm: false, bal: false, stats: false, txns: false, ident: false });
    S.map     = read('map', {});
    S.txns    = read('txns', []);
    S.stats   = read('stats', {});
    S.ident   = read('ident', {});
    S.balance = read('balance', null);
    S.lic     = read('lic', null);
  }

  /* ---------------- helpers ---------------- */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dmy(d) { return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function money(n) { return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function txid() { var s = ''; while (s.length < 8) s += Math.random().toString(36).slice(2).toUpperCase(); return 'TWX' + s.slice(0, 8); }
  function onTrading() { return location.pathname.indexOf('/trading') === 0; }

  /* ---------------- license (real, not fake) ---------------- */
  var REVOKED = [];
  function licCheck(key) {
    var k = String(key || '').toUpperCase().trim();
    var m = /^TWX-(\d{8})(?:-[0-9A-Z]{4})?$/.exec(k);
    if (!m) return { ok: false, why: 'Format: TWX-YYYYMMDD' };
    if (REVOKED.indexOf(k) > -1) return { ok: false, why: 'Revoked' };
    var y = +m[1].slice(0, 4), mo = +m[1].slice(4, 6), d = +m[1].slice(6, 8);
    var exp = new Date(y, mo - 1, d);
    if (isNaN(exp.getTime()) || exp.getMonth() !== mo - 1 || exp.getDate() !== d) return { ok: false, why: 'Invalid date' };
    if (exp.getTime() < Date.now()) return { ok: false, why: 'Expired ' + ymd(exp) };
    return { ok: true, exp: exp };
  }
  function licOk() { return !!(S.lic && S.lic.ok); }

  /* ---------------- selector resolution ---------------- */
  function q(slot) { var s = S.map[slot]; if (!s) return null; try { return document.querySelector(s); } catch (e) { return null; } }
  function pick(slot, fallback) { return q(slot) || fallback(); }

  function cssPath(el) {
    var parts = [], node = el, depth = 0;
    while (node && node.nodeType === 1 && depth < 6) {
      var sel = node.tagName.toLowerCase();
      if (node.id) { parts.unshift('#' + CSS.escape(node.id)); break; }
      var cls = (node.getAttribute('class') || '').trim().split(/\s+/).filter(function (c) { return c && c.length < 40; }).slice(0, 2);
      if (cls.length) sel += '.' + cls.map(function (c) { return CSS.escape(c); }).join('.');
      if (node.parentElement) {
        var i = Array.prototype.indexOf.call(node.parentElement.children, node) + 1;
        sel += ':nth-child(' + i + ')';
      }
      parts.unshift(sel); node = node.parentElement; depth++;
    }
    return parts.join(' > ');
  }

  /* ---------------- heuristics ---------------- */
  function leaves(scope) {
    return (scope || document).querySelectorAll('span,div,p,h1,h2,h3,h4,strong,b,button,a,td,li');
  }

  function guessBalance() {
    var best = null, score = -1e9, nodes = leaves();
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.children.length) continue;
      var t = (el.textContent || '').trim();
      if (!/^\$?\s?\d{1,3}(,\d{3})*(\.\d{1,2})?$/.test(t) || t.length > 14) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 12) continue;
      var s = Math.max(0, 500 - r.top) / 10 + (r.width > 50 ? 8 : 0);
      if (parseFloat(getComputedStyle(el).fontSize) > 18) s += 14;
      var ctx = '', p = el;
      for (var k = 0; k < 4 && p; k++) { ctx += ' ' + (p.textContent || '').slice(0, 120); p = p.parentElement; }
      if (/balance/i.test(ctx)) s += 45;
      if (/equity|credit|bonus/i.test(ctx)) s -= 12;
      if (/demo|live/i.test(ctx)) s += 6;
      if (s > score) { score = s; best = el; }
    }
    return best;
  }

  function guessBadge() {
    var nodes = document.querySelectorAll('span,div,button,p');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.children.length > 1) continue;
      if (/^(demo|live|real)$/i.test((el.textContent || '').trim())) return el;
    }
    return null;
  }

  function guessName() {
    var scope = document.querySelector('header, nav, [class*="header" i], [class*="user" i]') || document.body;
    var nodes = leaves(scope);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.children.length) continue;
      var t = el.textContent.trim();
      if (t.length < 3 || t.length > 40) continue;
      if (!/^[A-Za-z][A-Za-z.'\- ]+$/.test(t)) continue;
      if (/^(balance|deposit|withdraw|trade|history|demo|live|settings|logout|profile|account|menu|home|help|search)$/i.test(t)) continue;
      return el;
    }
    return null;
  }

  function guessAvatar() {
    var imgs = document.querySelectorAll('header img, nav img, [class*="avatar" i], [class*="user" i] img');
    for (var i = 0; i < imgs.length; i++) {
      var src = imgs[i].src || '';
      if (/logo|brand|icon-|favicon/i.test(src)) continue;
      return imgs[i];
    }
    return null;
  }

  function guessFlag() {
    return document.querySelector('[class*="fi-"],[class*="flag" i]');
  }

  function guessTxList() {
    var nodes = document.querySelectorAll('div,ul,tbody,section');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.children.length < 2) continue;
      var hits = 0;
      for (var j = 0; j < el.children.length; j++) {
        if (/success|fail|process|wait|pending|complete/i.test(el.children[j].textContent || '')) hits++;
      }
      if (hits >= 2) return el;
    }
    return null;
  }

  function rowTemplate(list) {
    for (var i = 0; i < list.children.length; i++) {
      var c = list.children[i];
      if (!c.hasAttribute('data-twxfx') && c.textContent.trim().length > 8) return c;
    }
    return null;
  }

  /* ---------------- painters ---------------- */
  function paintBalance() {
    var el = pick('balance', guessBalance);
    if (!el || S.balance == null) return;
    var want = money(S.balance);
    if (el.textContent.trim() !== want) el.textContent = want;
  }

  function replaceText(root, re, rep) {
    if (!root) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n, hits = [];
    while ((n = w.nextNode())) if (re.test(n.nodeValue)) hits.push(n);
    hits.forEach(function (t) { t.nodeValue = t.nodeValue.replace(re, rep); });
  }

  function makeLive() {
    var badge = pick('badge', guessBadge);
    if (badge) {
      if (/demo/i.test(badge.textContent)) badge.textContent = 'Live';
      badge.setAttribute('data-twxfx-badge', '1');
    }
    var scope = q('header') || document.querySelector('header, nav') || document.querySelector('main') || document.body;
    replaceText(scope, /\bDemo\b/g, 'Live');
    replaceText(scope, /\bDEMO\b/g, 'LIVE');
    replaceText(scope, /\bDemo Account\b/gi, 'Live Account');
  }

  function killWatermark() {
    var wm = document.querySelectorAll('[class*="watermark" i],[id*="watermark" i]');
    for (var i = 0; i < wm.length; i++) wm[i].style.visibility = 'hidden';
    var cv = document.querySelectorAll('canvas');
    for (var j = 0; j < cv.length; j++) {
      var el = cv[j], cs = getComputedStyle(el);
      if (el.hasAttribute('data-twxfx-keep')) continue;
      if (cs.position === 'fixed' && cs.pointerEvents === 'none') el.style.visibility = 'hidden';
    }
  }

  var STAT_RE = {
    trades: /^(total\s+)?trades$/i,
    wins: /^(profitable|winning|won)\s*(trades)?$/i,
    winrate: /win\s*rate|accuracy|winning\s*%/i,
    avg: /avg\.?\s*(profit|trade)/i,
    max: /(max|best)\s*(profit|trade)/i
  };

  function paintStats() {
    var nodes = leaves();
    Object.keys(S.stats).forEach(function (k) {
      var v = S.stats[k];
      if (v == null || v === '') return;
      var re = STAT_RE[k];
      if (!re) return;
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (el.children.length) continue;
        if (!re.test(el.textContent.trim())) continue;
        var box = el.parentElement, hop = 0;
        while (box && hop < 3) {
          var vals = leaves(box);
          for (var j = 0; j < vals.length; j++) {
            var c = vals[j];
            if (c.children.length || c === el) continue;
            var t = c.textContent.trim();
            if (!/^[+\-]?\$?\s?\d[\d,]*\.?\d{0,2}%?$/.test(t)) continue;
            var want = k === 'winrate' ? v + '%' : String(v);
            if (t !== want) c.textContent = want;
            return;
          }
          box = box.parentElement; hop++;
        }
      }
    });
  }

  function paintIdent() {
    if (S.ident.name) {
      var n = pick('name', guessName);
      if (n && n.textContent.trim() !== S.ident.name) n.textContent = S.ident.name;
    }
    if (S.ident.avatar) {
      var a = pick('avatar', guessAvatar);
      if (a && a.tagName === 'IMG') { a.removeAttribute('srcset'); a.src = S.ident.avatar; }
    }
    if (S.ident.flag) {
      var f = pick('flag', guessFlag), cc = S.ident.flag.toLowerCase().slice(0, 2);
      if (f) {
        if (f.tagName === 'IMG') f.src = 'https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/' + cc + '.svg';
        else if (/fi-/.test(f.className)) f.className = f.className.replace(/fi-[a-z]{2}/g, 'fi-' + cc);
      }
    }
  }

  function fillRow(row, t) {
    var used = {}, all = row.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.children.length) continue;
      var txt = el.textContent.trim();
      if (!used.date && /(\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4})|(\d{1,2}:\d{2})/.test(txt)) { el.textContent = dmy(new Date(t.date)); used.date = 1; continue; }
      if (!used.amt && /^[+\-]?\$?\s?\d[\d,]*\.?\d{0,2}$/.test(txt)) { el.textContent = (t.dir > 0 ? '+' : '-') + money(t.amount); used.amt = 1; continue; }
      if (!used.status && /success|fail|process|wait|pending|complete/i.test(txt)) { el.textContent = t.status; used.status = 1; continue; }
      if (!used.method && /easypaisa|jazzcash|usdt|binance|trc|bep|bank/i.test(txt)) { el.textContent = t.method; used.method = 1; continue; }
      if (!used.id && /^[A-Z0-9]{6,}$/.test(txt)) { el.textContent = t.id; used.id = 1; }
    }
  }

  function paintTxns() {
    var list = pick('txlist', guessTxList);
    if (!list) return;
    var stale = list.querySelectorAll('[data-twxfx]');
    for (var i = 0; i < stale.length; i++) stale[i].remove();
    if (!S.txns.length) return;
    var tpl = rowTemplate(list);
    S.txns.slice().reverse().forEach(function (t) {
      var row;
      if (tpl) { row = tpl.cloneNode(true); }
      else {
        row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:8px;justify-content:space-between;padding:8px 10px;font-size:12px;border-bottom:1px solid rgba(128,128,128,.18)';
        row.innerHTML = '<span></span><span></span><span></span>';
      }
      row.setAttribute('data-twxfx', t.id);
      fillRow(row, t);
      list.insertBefore(row, list.firstChild);
    });
  }

  /* ---------------- apply loop ---------------- */
  function apply() {
    if (!S.alive || S.busy || !onTrading()) return;
    S.busy = true;
    try {
      if (S.on.wm) killWatermark();
      if (S.on.live) makeLive();
      if (S.on.bal) paintBalance();
      if (S.on.stats) paintStats();
      if (S.on.ident) paintIdent();
      if (S.on.txns) paintTxns();
    } catch (e) { console.warn('[TWX]', e); }
    setTimeout(function () { S.busy = false; }, 0);
  }

  function schedule() {
    if (S.pend) return;
    S.pend = true;
    setTimeout(function () { S.pend = false; apply(); }, 80);
  }

  /* ---------------- UI ---------------- */
  function toast(msg) {
    if (!S.root) return;
    var t = S.root.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }

  function buildUI() {
    var host = document.createElement('div');
    host.id = '__twx_host';
    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML = [
      '<style>',
      ':host{all:initial}*{box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}',
      '#fab{position:fixed;right:14px;bottom:14px;width:46px;height:46px;border-radius:13px;border:1px solid #6f3dfa;',
      'background:#101018;color:#d3c9ff;font-size:11px;font-weight:800;letter-spacing:.6px;cursor:pointer;',
      'box-shadow:0 10px 26px #0009;z-index:2147483001}',
      '#panel{position:fixed;right:14px;bottom:70px;width:330px;max-height:72vh;overflow:auto;background:#0d0d15;color:#e8e8f2;',
      'border:1px solid #262636;border-radius:14px;box-shadow:0 24px 70px #000c;font-size:12px;display:none;z-index:2147483001}',
      '#panel.show{display:block}',
      'header{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid #1f1f2c;',
      'position:sticky;top:0;background:#0d0d15;z-index:2}',
      'header b{font-size:12px;letter-spacing:.3px;color:#cfc6ff}',
      'header span{font-size:10px;color:#6a6a80}',
      'header button{background:none;border:0;color:#8d8da3;font-size:16px;cursor:pointer;line-height:1}',
      '.tabs{display:flex;gap:2px;padding:8px 8px 0;flex-wrap:wrap}',
      '.tabs button{flex:1;min-width:52px;padding:6px 4px;font-size:10px;border:1px solid #23232f;background:#14141f;color:#9c9cb4;',
      'border-radius:7px;cursor:pointer}',
      '.tabs button.on{background:#241b46;border-color:#6f3dfa;color:#d8ceff}',
      '.pane{display:none;padding:10px 12px 14px}.pane.on{display:block}',
      'label.row{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:11.5px;color:#c2c2d4}',
      'input[type=checkbox]{accent-color:#6f3dfa;width:14px;height:14px}',
      '.f{display:flex;flex-direction:column;gap:3px;margin:7px 0}',
      '.f label{font-size:10.5px;color:#7d7d95;text-transform:uppercase;letter-spacing:.4px}',
      '.f input,.f select{width:100%;height:28px;padding:0 8px;border-radius:7px;border:1px solid #2a2a3a;background:#14141f;color:#e8e8f2;font-size:12px}',
      '.btns{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}',
      'button.b{flex:1;min-width:70px;height:28px;border-radius:7px;border:1px solid #2f2f42;background:#191926;color:#c9c9dc;font-size:11px;cursor:pointer}',
      'button.b.p{background:#6f3dfa;border-color:#6f3dfa;color:#fff;font-weight:600}',
      'button.b.d{color:#ff9b9b;border-color:#3d2430}',
      '.note{font-size:10.5px;color:#6f6f88;line-height:1.45;margin:6px 0}',
      '.tx{display:flex;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid #1c1c28;font-size:11px}',
      '.tx b{flex:1;font-weight:500;color:#c8c8db}.tx i{color:#7d7d95;font-style:normal;font-size:10px}',
      '.tx button{background:none;border:0;color:#ff8f8f;cursor:pointer;font-size:12px}',
      '.pin{font-size:9.5px;padding:0 6px;height:18px;border-radius:5px;border:1px solid #2f2f42;background:#15151f;color:#8f8fb0;cursor:pointer}',
      '#toast{position:fixed;left:50%;transform:translate(-50%,14px);bottom:80px;background:#1a1a28;border:1px solid #33334a;',
      'color:#dedeee;padding:7px 12px;border-radius:9px;font-size:11px;opacity:0;transition:.2s;pointer-events:none;z-index:2147483002}',
      '#toast.show{opacity:1;transform:translate(-50%,0)}',
      '</style>',

      '<button id="fab">TWX</button>',
      '<div id="panel">',
        '<header><div><b>Terminal Kit</b><br><span id="licline">no license</span></div><button data-act="close">&times;</button></header>',
        '<div class="tabs">',
          '<button data-tab="live" class="on">Live</button>',
          '<button data-tab="bal">Balance</button>',
          '<button data-tab="stats">Stats</button>',
          '<button data-tab="tx">Trades</button>',
          '<button data-tab="id">Identity</button>',
          '<button data-tab="tools">Tools</button>',
        '</div>',

        '<div class="pane on" data-pane="live">',
          '<label class="row"><input type="checkbox" data-k="live"> Demo → Live rebrand</label>',
          '<label class="row"><input type="checkbox" data-k="wm"> Kill watermark / overlay</label>',
          '<label class="row"><input type="checkbox" data-k="bal"> Balance override</label>',
          '<label class="row"><input type="checkbox" data-k="stats"> Stats override</label>',
          '<label class="row"><input type="checkbox" data-k="txns"> Fake transactions</label>',
          '<label class="row"><input type="checkbox" data-k="ident"> Identity override</label>',
          '<p class="note">Master switch. Har toggle apni value localStorage mein rakhta hai aur route change par bhi bacha rehta hai.</p>',
        '</div>',

        '<div class="pane" data-pane="bal">',
          '<div class="f"><label>Shown balance (USD)</label><input type="number" step="0.01" id="balIn" placeholder="25000"></div>',
          '<div class="btns"><button class="b p" data-act="setbal">Apply</button>',
          '<button class="b" data-act="pick" data-slot="balance">Pin element</button>',
          '<button class="b d" data-act="clearpin" data-slot="balance">Unpin</button></div>',
          '<p class="note">Auto-guess top-of-page amount dhoondta hai. Agar galat element pakde to Pin karke asli balance par click karo.</p>',
        '</div>',

        '<div class="pane" data-pane="stats">',
          '<div class="f"><label>Total trades</label><input type="number" data-k="st_trades"></div>',
          '<div class="f"><label>Profitable trades</label><input type="number" data-k="st_wins"></div>',
          '<div class="f"><label>Win rate %</label><input type="number" data-k="st_winrate"></div>',
          '<div class="f"><label>Avg profit</label><input type="number" step="0.01" data-k="st_avg"></div>',
          '<div class="f"><label>Max profit</label><input type="number" step="0.01" data-k="st_max"></div>',
          '<p class="note">Label ke sabse qareeb wali numeric value likhta hai — koi hardcoded class nahi.</p>',
        '</div>',

        '<div class="pane" data-pane="tx">',
          '<div class="f"><label>Amount</label><input type="number" step="0.01" id="txAmt" placeholder="150"></div>',
          '<div class="f"><label>Direction</label><select id="txDir"><option value="1">Deposit (+)</option><option value="-1">Withdraw (−)</option></select></div>',
          '<div class="f"><label>Status</label><select id="txSt"><option>Successed</option><option>Processing</option><option>Waiting confirmation</option><option>Failed</option></select></div>',
          '<div class="f"><label>Method</label><select id="txMet"><option>Easypaisa</option><option>Jazzcash</option><option>USDT BEP-20</option><option>USDT TRC-20</option><option>Binance Pay</option></select></div>',
          '<div class="f"><label>Date</label><input type="date" id="txDate"></div>',
          '<div class="btns"><button class="b p" data-act="addtx">Add</button>',
          '<button class="b" data-act="pick" data-slot="txlist">Pin list</button>',
          '<button class="b d" data-act="clearpin" data-slot="txlist">Unpin</button></div>',
          '<div id="txlist"></div>',
        '</div>',

        '<div class="pane" data-pane="id">',
          '<div class="f"><label>Display name</label><input type="text" data-k="id_name" placeholder="Ahmed Raza"></div>',
          '<div class="f"><label>Avatar URL</label><input type="text" data-k="id_avatar" placeholder="https://..."></div>',
          '<div class="f"><label>Country code (2 letters)</label><input type="text" maxlength="2" data-k="id_flag" placeholder="pk"></div>',
          '<div class="btns"><button class="b" data-act="pick" data-slot="name">Pin name</button>',
          '<button class="b" data-act="pick" data-slot="avatar">Pin avatar</button>',
          '<button class="b" data-act="pick" data-slot="flag">Pin flag</button></div>',
        '</div>',

        '<div class="pane" data-pane="tools">',
          '<div class="f"><label>License key</label><input type="text" id="licIn" placeholder="TWX-20270613"></div>',
          '<div class="btns"><button class="b p" data-act="setlic">Validate</button></div>',
          '<div class="btns"><button class="b" data-act="scan">Scan &amp; log</button>',
          '<button class="b" data-act="copy">Export config</button>',
          '<button class="b" data-act="paste">Import config</button></div>',
          '<div class="btns"><button class="b d" data-act="reset">Reset everything</button></div>',
          '<p class="note">Scan F12 console mein candidates print karta hai (element + suggested selector).</p>',
        '</div>',
      '</div>',
      '<div id="toast"></div>'
    ].join('');

    document.documentElement.appendChild(host);
    S.host = host; S.root = root;

    root.getElementById('fab').addEventListener('click', function () { toggle(); });
    root.addEventListener('click', function (e) {
      var tab = e.target.closest('[data-tab]');
      if (tab) { showTab(tab.getAttribute('data-tab')); return; }
      var btn = e.target.closest('[data-act]');
      if (btn) act(btn.getAttribute('data-act'), btn.getAttribute('data-slot'));
    });
    root.addEventListener('change', onInput);
    root.addEventListener('input', onInput);

    if (S.balance != null) root.getElementById('balIn').value = S.balance;
    root.getElementById('txDate').value = ymd(new Date());
  }

  function showTab(name) {
    Array.prototype.forEach.call(S.root.querySelectorAll('[data-tab]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === name);
    });
    Array.prototype.forEach.call(S.root.querySelectorAll('[data-pane]'), function (p) {
      p.classList.toggle('on', p.getAttribute('data-pane') === name);
    });
  }

  function onInput(e) {
    var f = e.target.closest('[data-k]');
    if (!f) return;
    var k = f.getAttribute('data-k');
    if (k.indexOf('st_') === 0) { S.stats[k.slice(3)] = f.value === '' ? null : f.value; write('stats', S.stats); }
    else if (k.indexOf('id_') === 0) { S.ident[k.slice(3)] = f.value.trim(); write('ident', S.ident); }
    else if (k in S.on) { S.on[k] = f.checked; write('on', S.on); }
    schedule();
  }

  function render() {
    if (!S.root) return;
    Array.prototype.forEach.call(S.root.querySelectorAll('[data-k]'), function (f) {
      var k = f.getAttribute('data-k');
      if (k in S.on) f.checked = !!S.on[k];
      else if (k.indexOf('st_') === 0) f.value = S.stats[k.slice(3)] == null ? '' : S.stats[k.slice(3)];
      else if (k.indexOf('id_') === 0) f.value = S.ident[k.slice(3)] || '';
    });
    var line = S.root.getElementById('licline');
    var l = licOk() ? licCheck(S.lic.key) : { ok: false, why: 'no license' };
    line.textContent = l.ok ? 'licensed → ' + ymd(l.exp) : l.why;

    var box = S.root.getElementById('txlist');
    box.textContent = '';
    S.txns.slice().reverse().forEach(function (t) {
      var row = document.createElement('div');
      row.className = 'tx';
      var b = document.createElement('b');
      b.textContent = (t.dir > 0 ? '+' : '-') + money(t.amount) + ' · ' + t.method;
      var i = document.createElement('i');
      i.textContent = t.status;
      var x = document.createElement('button');
      x.textContent = '×';
      x.setAttribute('data-act', 'deltx');
      x.setAttribute('data-slot', t.id);
      row.appendChild(b); row.appendChild(i); row.appendChild(x);
      box.appendChild(row);
    });
  }

  function act(a, slot) {
    switch (a) {
      case 'close': toggle(false); break;
      case 'pick': startPick(slot); break;
      case 'clearpin': delete S.map[slot]; write('map', S.map); toast('Unpinned: ' + slot); apply(); break;
      case 'setbal': {
        var v = parseFloat(S.root.getElementById('balIn').value);
        if (isNaN(v)) { toast('Number daalo'); break; }
        S.balance = v; write('balance', v); S.on.bal = true; write('on', S.on);
        render(); apply(); toast('Balance set: ' + money(v)); break;
      }
      case 'addtx': addTx(); break;
      case 'deltx': S.txns = S.txns.filter(function (t) { return t.id !== slot; }); write('txns', S.txns); render(); apply(); break;
      case 'setlic': {
        var k = S.root.getElementById('licIn').value;
        var r = licCheck(k);
        S.lic = r.ok ? { ok: true, key: k.toUpperCase().trim() } : null;
        write('lic', S.lic);
        render(); toast(r.ok ? 'License valid' : r.why); break;
      }
      case 'scan': scan(); break;
      case 'copy': copyCfg(); break;
      case 'paste': pasteCfg(); break;
      case 'reset': resetAll(); break;
    }
  }

  function addTx() {
    var amt = parseFloat(S.root.getElementById('txAmt').value);
    if (isNaN(amt) || amt <= 0) { toast('Amount daalo'); return; }
    var date = S.root.getElementById('txDate').value || ymd(new Date());
    S.txns.push({
      id: txid(),
      amount: amt,
      dir: +S.root.getElementById('txDir').value,
      status: S.root.getElementById('txSt').value,
      method: S.root.getElementById('txMet').value,
      date: date
    });
    if (S.txns.length > 40) S.txns = S.txns.slice(-40);
    write('txns', S.txns);
    S.on.txns = true; write('on', S.on);
    S.root.getElementById('txAmt').value = '';
    render(); apply(); toast('Transaction add');
  }

  function scan() {
    var out = {
      balance: guessBalance(), badge: guessBadge(), name: guessName(),
      avatar: guessAvatar(), flag: guessFlag(), txlist: guessTxList()
    };
    console.group('%c[TWX] candidates', 'color:#6f3dfa');
    Object.keys(out).forEach(function (k) {
      var el = out[k];
      console.log(k + ':', el || '—', el ? cssPath(el) : '');
    });
    console.groupEnd();
    toast('Console mein log ho gaya (F12)');
  }

  function copyCfg() {
    var cfg = { v: VERSION, on: S.on, map: S.map, balance: S.balance, stats: S.stats, ident: S.ident, txns: S.txns };
    var s = JSON.stringify(cfg);
    if (navigator.clipboard) navigator.clipboard.writeText(s).then(function () { toast('Config copy'); }, function () { console.log(s); });
    else console.log(s);
  }

  function pasteCfg() {
    var s = window.prompt('Config JSON paste karo');
    if (!s) return;
    try {
      var c = JSON.parse(s);
      if (c.on) write('on', c.on), S.on = c.on;
      if (c.map) write('map', c.map), S.map = c.map;
      if ('balance' in c) write('balance', c.balance), S.balance = c.balance;
      if (c.stats) write('stats', c.stats), S.stats = c.stats;
      if (c.ident) write('ident', c.ident), S.ident = c.ident;
      if (Array.isArray(c.txns)) write('txns', c.txns), S.txns = c.txns;
      render(); apply(); toast('Config import');
    } catch (e) { toast('Invalid JSON'); }
  }

  function resetAll() {
    ['on', 'map', 'txns', 'stats', 'ident', 'balance', 'lic'].forEach(drop);
    S.on = {}; S.map = {}; S.txns = []; S.stats = {}; S.ident = {}; S.balance = null; S.lic = null;
    render(); apply(); toast('Sab reset');
  }

  /* ---------------- picker ---------------- */
  function startPick(slot) {
    if (!slot) return;
    S.pickSlot = slot;
    toggle(false);
    toast('Element par click karo: ' + slot);
    document.addEventListener('click', pickHandler, true);
  }

  function pickHandler(e) {
    if (S.host && e.composedPath && e.composedPath().indexOf(S.host) > -1) return;
    e.preventDefault();
    e.stopPropagation();
    document.removeEventListener('click', pickHandler, true);
    var el = e.target;
    S.map[S.pickSlot] = cssPath(el);
    write('map', S.map);
    S.pickSlot = null;
    toggle(true);
    render(); apply();
    toast('Pinned');
  }

  /* ---------------- lifecycle ---------------- */
  function toggle(force) {
    if (!S.root) return;
    var want = force == null ? !S.visible : force;
    S.visible = want;
    S.root.getElementById('panel').classList.toggle('show', want);
    if (want) render();
  }

  function hookNav() {
    if (S.navHooked) return;
    S.navHooked = true;
    ['pushState', 'replaceState'].forEach(function (m) {
      var orig = history[m];
      history[m] = function () {
        var r = orig.apply(this, arguments);
        setTimeout(function () { apply(); }, 60);
        return r;
      };
    });
    window.addEventListener('popstate', function () { apply(); });
  }

  function startObserver() {
    if (S.obs) S.obs.disconnect();
    S.obs = new MutationObserver(schedule);
    S.obs.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['class', 'src', 'style']
    });
  }

  window.addEventListener('beforeunload', function () {
    S.alive = false;
    if (S.obs) S.obs.disconnect();
    document.removeEventListener('click', pickHandler, true);
  });

  /* ---------------- public api ---------------- */
  window.__twx = {
    version: VERSION,
    toggle: toggle,
    apply: apply,
    scan: scan,
    state: S,
    license: licCheck,
    newKey: function (days) {
      var d = new Date(); d.setDate(d.getDate() + (days || 30));
      return 'TWX-' + ymd(d).replace(/-/g, '');
    }
  };

  /* ---------------- boot ---------------- */
  load();
  if (!onTrading()) { console.warn('[TWX] /trading par chalao'); return; }
  buildUI();
  hookNav();
  startObserver();
  render();
  apply();
  console.log('%c TradoWix Terminal Kit v' + VERSION, 'color:#6f3dfa;font-weight:700');
})();