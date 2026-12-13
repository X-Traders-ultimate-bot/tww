(function () {
  'use strict';

  if (window.__twx && typeof window.__twx.destroy === 'function') {
    window.__twx.destroy();
  }

  var P = 'twx_m_';

  function read(k, d) {
    try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
  }
  function write(k, v) {
    try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {}
  }

  var S = {
    alive: true,
    busy: false,
    open: false,
    pend: false,
    allowNativeTournament: false,
    obs: null,
    poll: null,
    host: null,
    root: null,
    cfg: {
      demoToLive: true,
      liveBal: '',
      demoBal: '',
      swapBal: false,
      name: 'XTraders',
      flag: 'pk',
      rank: '1',
      pnl: '0.00',
      tradesToday: '0'
    }
  };

  function load() {
    var saved = read('cfg', null);
    if (saved && typeof saved === 'object') {
      S.cfg = Object.assign({}, S.cfg, saved);
    }
  }

  function save() {
    write('cfg', S.cfg);
  }

  function fmtMoney(v) {
    var n = parseFloat(String(v == null ? 0 : v).replace(/[^0-9.-]/g, ''));
    if (isNaN(n)) n = 0;
    var sign = n < 0 ? '-' : '';
    return sign + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function isKit(el) {
    if (!el) return false;
    if (S.host && (el === S.host || S.host.contains(el))) return true;
    if (el.closest && el.closest('[data-twx-kit="1"]')) return true;
    return false;
  }

  function leaves(scope) {
    var all = (scope || document).querySelectorAll('span,div,p,h1,h2,h3,h4,strong,b,button,a,td,li');
    var out = [];
    for (var i = 0; i < all.length; i++) {
      if (!isKit(all[i]) && all[i].children.length === 0) out.push(all[i]);
    }
    return out;
  }

  function setTxt(el, val) {
    if (!el || isKit(el) || el.children.length > 0) return;
    if (el.textContent !== val) el.textContent = val;
  }

  function replaceDemoText(root) {
    if (!root || isKit(root)) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n, list = [];
    while ((n = w.nextNode())) {
      if (n.parentElement && isKit(n.parentElement)) continue;
      if (/\bdemo\b/i.test(n.nodeValue)) list.push(n);
    }
    list.forEach(function (t) {
      var next = t.nodeValue
        .replace(/\bDemo Account\b/gi, 'Live Account')
        .replace(/\bDEMO ACCOUNT\b/g, 'LIVE ACCOUNT')
        .replace(/\bDEMO\b/g, 'LIVE')
        .replace(/\bDemo\b/g, 'Live');
      if (t.nodeValue !== next) t.nodeValue = next;
    });
  }

  function setFlagEl(el, cc) {
    if (!el || isKit(el) || !/^[a-z]{2}$/.test(cc)) return;
    if (el.tagName === 'IMG') {
      var url = 'https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/' + cc + '.svg';
      if (el.src !== url) el.src = url;
    } else if (/fi-/.test(el.className)) {
      var next = el.className.replace(/fi-[a-z]{2}/g, 'fi-' + cc);
      if (el.className !== next) el.className = next;
    }
  }

  function applyAll() {
    if (!S.alive || S.busy || location.pathname.indexOf('/trading') !== 0) return;
    S.busy = true;
    try {
      var nodes = leaves();
      var bodyText = ((document.body && document.body.innerText) || '');
      var isDemoView = /demo account/i.test(bodyText) || /you're now trading on a\s+demo account/i.test(bodyText);

      // 1. Balances & Demo/Live icons/badges
      var effLive = S.cfg.swapBal ? S.cfg.demoBal : S.cfg.liveBal;
      var effDemo = S.cfg.swapBal ? S.cfg.liveBal : S.cfg.demoBal;

      if (effLive !== '' && effLive != null && !isDemoView) {
        var liveFmt = fmtMoney(effLive);
        for (var b1 = 0; b1 < nodes.length; b1++) {
          var elB1 = nodes[b1];
          var txtB1 = (elB1.textContent || '').trim();
          if (/^[+\-]?\s?\$\s?\d{1,3}(,\d{3})*(\.\d{1,2})?$/.test(txtB1)) {
            var top1 = elB1.getBoundingClientRect().top;
            if (top1 < 120) setTxt(elB1, liveFmt);
          }
        }
      }

      if (effDemo !== '' && effDemo != null && isDemoView) {
        var demoFmt = fmtMoney(effDemo);
        for (var b2 = 0; b2 < nodes.length; b2++) {
          var elB2 = nodes[b2];
          var txtB2 = (elB2.textContent || '').trim();
          if (/^[+\-]?\s?\$\s?\d{1,3}(,\d{3})*(\.\d{1,2})?$/.test(txtB2)) {
            var top2 = elB2.getBoundingClientRect().top;
            if (top2 < 420) setTxt(elB2, demoFmt);
          }
        }
      }

      // 2. Demo -> Live rebrand while keeping badge/icon structure intact
      if (S.cfg.demoToLive) {
        replaceDemoText(document.querySelector('header, nav') || document.body);
        for (var i = 0; i < nodes.length; i++) {
          var el = nodes[i];
          var t = (el.textContent || '').trim();
          if (/^(demo|live|real)$/i.test(t) && /demo/i.test(t)) {
            setTxt(el, t === t.toUpperCase() ? 'LIVE' : 'Live');
          } else if (/demo account/i.test(t)) {
            setTxt(el, t.replace(/demo account/i, 'Live Account'));
          } else if (/you're now trading on a\s+demo account/i.test(t)) {
            setTxt(el, t.replace(/demo account/i, 'Live account'));
          }
        }
      }

      // 3. Name, Flag, Leaderboard Rank, P&L & Trades Today
      var cc = (S.cfg.flag || '').toLowerCase().trim().slice(0, 2);
      if (/^[a-z]{2}$/.test(cc)) {
        var flags = document.querySelectorAll('[class*="fi-"],[class*="flag" i]');
        for (var f = 0; f < flags.length; f++) setFlagEl(flags[f], cc);
      }

      var name = (S.cfg.name || '').trim();
      var tradesNum = String(parseInt(S.cfg.tradesToday, 10) || 0);
      var pnlTxt = fmtMoney(S.cfg.pnl);
      var rankNum = String(parseInt(S.cfg.rank, 10) || 1);

      for (var j = 0; j < nodes.length; j++) {
        var nEl = nodes[j];
        var nTxt = (nEl.textContent || '').trim();
        if (name && (nTxt === 'XTraders' || nTxt === 'Mohid') && nTxt !== name) {
          setTxt(nEl, name);
        }
        if (/^\d+\s+trades\s+today$/i.test(nTxt)) {
          setTxt(nEl, tradesNum + ' trades today');
        }
      }

      if (bodyText.toLowerCase().indexOf('leaderboard') > -1) {
        var flagHtml = /^[a-z]{2}$/.test(cc)
          ? '<img src="https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/' + cc + '.svg" style="width:16px;height:12px;border-radius:2px;object-fit:cover;vertical-align:middle;margin-right:6px" />'
          : '';
        var lbHtml = '<span>#' + rankNum + ' · ' + flagHtml + (name || 'XTraders') + ' (' + tradesNum + ' trades today)</span><span style="color:#16a34a">+' + pnlTxt + '</span>';
        var existing = document.querySelector('[data-twx-lb="1"]');
        var listBox = document.querySelector('tbody, [class*="leaderboard" i] ul, [class*="leaderboard" i] [class*="list" i]') || document.querySelector('main');
        if (!existing && listBox && !isKit(listBox)) {
          var row = document.createElement('div');
          row.setAttribute('data-twx-lb', '1');
          row.setAttribute('data-twx-kit', '1');
          row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:9px 12px;margin:6px 0;border-radius:10px;background:rgba(111,61,250,.14);border:1px solid rgba(111,61,250,.45);font-size:12px;font-weight:700;';
          row.innerHTML = lbHtml;
          listBox.insertBefore(row, listBox.firstChild);
        } else if (existing && existing.innerHTML !== lbHtml) {
          existing.innerHTML = lbHtml;
        }
      }
    } finally {
      S.busy = false;
    }
  }

  function schedule() {
    if (S.pend) return;
    S.pend = true;
    setTimeout(function () { S.pend = false; applyAll(); }, 80);
  }

  function toggle(force) {
    if (!S.root) return;
    S.open = force == null ? !S.open : !!force;
    S.root.getElementById('panel').classList.toggle('show', S.open);
    if (S.open) syncUI();
  }

  function syncUI() {
    if (!S.root) return;
    S.root.getElementById('i_live').checked = !!S.cfg.demoToLive;
    S.root.getElementById('i_swap').checked = !!S.cfg.swapBal;
    S.root.getElementById('i_livebal').value = S.cfg.liveBal || '';
    S.root.getElementById('i_demobal').value = S.cfg.demoBal || '';
    S.root.getElementById('i_name').value = S.cfg.name || '';
    S.root.getElementById('i_flag').value = S.cfg.flag || '';
    S.root.getElementById('i_rank').value = S.cfg.rank || '';
    S.root.getElementById('i_pnl').value = S.cfg.pnl || '';
    S.root.getElementById('i_trades').value = S.cfg.tradesToday || '';
  }

  function buildUI() {
    var host = document.createElement('div');
    host.id = '__twx_m_host';
    host.setAttribute('data-twx-kit', '1');
    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML = [
      '<style>',
      ':host{all:initial}*{box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif}',
      '#panel{position:fixed;right:14px;bottom:70px;width:305px;max-height:76vh;overflow:auto;background:#0e0e16;color:#f1f5f9;',
      'border:1px solid #2b2b3d;border-radius:12px;padding:12px;display:none;z-index:2147483001;box-shadow:0 18px 50px #000b;font-size:12px}',
      '#panel.show{display:block}',
      '.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-weight:700;color:#d8ceff}',
      '.top button{background:none;border:0;color:#94a3b8;font-size:16px;cursor:pointer}',
      '.row{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:11.5px}',
      '.f{display:flex;flex-direction:column;gap:3px;margin:6px 0}',
      '.f label{font-size:10px;color:#94a3b8;text-transform:uppercase}',
      '.f input{height:27px;padding:0 8px;border-radius:7px;border:1px solid #2d2d42;background:#161622;color:#fff;font-size:12px}',
      '.btns{display:flex;gap:6px;margin-top:10px}',
      'button.b{flex:1;height:28px;border-radius:7px;border:1px solid #6f3dfa;background:#6f3dfa;color:#fff;font-size:11px;font-weight:600;cursor:pointer}',
      'button.b.sec{background:#191926;border-color:#2d2d42;color:#cbd5e1}',
      '</style>',
      '<div id="panel">',
        '<div class="top"><span>Terminal Kit</span><button id="b_close">&times;</button></div>',
        '<label class="row"><input type="checkbox" id="i_live"> Demo → Live mode</label>',
        '<label class="row"><input type="checkbox" id="i_swap"> Swap Live ↔ Demo balances</label>',
        '<div class="f"><label>Live Balance (USD)</label><input id="i_livebal" placeholder="250"></div>',
        '<div class="f"><label>Demo Balance (USD)</label><input id="i_demobal" placeholder="10000"></div>',
        '<div class="f"><label>Name</label><input id="i_name" placeholder="XTraders"></div>',
        '<div class="f"><label>Flag (2 letters)</label><input id="i_flag" maxlength="2" placeholder="pk"></div>',
        '<div class="f"><label>Leaderboard Rank (#)</label><input id="i_rank" placeholder="1"></div>',
        '<div class="f"><label>Leaderboard P&amp;L (USD)</label><input id="i_pnl" placeholder="500"></div>',
        '<div class="f"><label>Trades Today</label><input id="i_trades" placeholder="12"></div>',
        '<div class="btns"><button class="b" id="b_apply">Apply</button><button class="b sec" id="b_real">Real Tournaments</button></div>',
      '</div>'
    ].join('');

    document.documentElement.appendChild(host);
    S.host = host;
    S.root = root;
    syncUI();

    root.getElementById('b_close').addEventListener('click', function () { toggle(false); });
    root.getElementById('b_apply').addEventListener('click', function () {
      S.cfg.demoToLive = !!root.getElementById('i_live').checked;
      S.cfg.swapBal = !!root.getElementById('i_swap').checked;
      S.cfg.liveBal = root.getElementById('i_livebal').value.trim();
      S.cfg.demoBal = root.getElementById('i_demobal').value.trim();
      S.cfg.name = root.getElementById('i_name').value.trim();
      S.cfg.flag = root.getElementById('i_flag').value.trim().toLowerCase().slice(0, 2);
      S.cfg.rank = root.getElementById('i_rank').value.trim();
      S.cfg.pnl = root.getElementById('i_pnl').value.trim();
      S.cfg.tradesToday = root.getElementById('i_trades').value.trim();
      save();
      applyAll();
      toggle(false);
    });
    root.getElementById('b_real').addEventListener('click', function () {
      toggle(false);
      var els = document.querySelectorAll('button, a, [role="button"], div, span');
      for (var i = 0; i < els.length; i++) {
        if (!isKit(els[i]) && (els[i].innerText || '').trim().toLowerCase() === 'tournaments') {
          S.allowNativeTournament = true;
          els[i].click();
          break;
        }
      }
    });
  }

  function findTournamentTrigger(target) {
    if (!target || !(target instanceof Element) || isKit(target)) return null;
    var el = target.closest('button, a, [role="button"], [role="tab"], div, span, li');
    if (!el || isKit(el)) return null;
    var txt = (el.innerText || el.textContent || '').trim().toLowerCase();
    var aria = (el.getAttribute('aria-label') || '').toLowerCase();
    var href = (el.getAttribute('href') || '').toLowerCase();
    if (txt === 'tournaments' || txt === 'tournament' || aria.indexOf('tournament') > -1 || href.indexOf('tournament') > -1) {
      return el;
    }
    var nav = el.closest('nav, footer, [class*="bottom" i], [class*="nav" i], [class*="tab" i]');
    if (nav && txt.indexOf('tournament') > -1) return el;
    return null;
  }

  function onDocClick(e) {
    var trig = findTournamentTrigger(e.target);
    if (!trig) return;
    if (S.allowNativeTournament) {
      S.allowNativeTournament = false;
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    toggle();
  }

  function destroy() {
    S.alive = false;
    if (S.obs) S.obs.disconnect();
    if (S.poll) clearInterval(S.poll);
    document.removeEventListener('click', onDocClick, true);
    if (S.host && S.host.parentNode) S.host.parentNode.removeChild(S.host);
    document.querySelectorAll('[data-twx-lb]').forEach(function (n) { n.remove(); });
  }

  window.__twx = { toggle: toggle, apply: applyAll, destroy: destroy };

  load();
  if (location.pathname.indexOf('/trading') !== 0) return;
  buildUI();
  document.addEventListener('click', onDocClick, true);
  S.obs = new MutationObserver(schedule);
  S.obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  S.poll = setInterval(applyAll, 800);
  applyAll();
})();
