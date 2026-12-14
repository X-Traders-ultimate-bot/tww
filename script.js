(() => {
  if (window.__TW_DEMO_TO_LIVE_MOD__) {
    try {
      window.__TW_DEMO_TO_LIVE_MOD__.toggleModal?.();
      return;
    } catch (_) {}
  }

  const STORAGE_KEY = "__tw_demo_to_live_v50__";
  const DEFAULT_LB_NAME = "TW Edition by (QX MODESHIFT)";
  const DEFAULT_LB_BASE = 100;
  const WHATSAPP_URL = "https://wa.me/";

  const FLAG_OPTIONS = [
    { code: "pk", label: "Pakistan" },
    { code: "in", label: "India" },
    { code: "bd", label: "Bangladesh" },
    { code: "ae", label: "United Arab Emirates" },
    { code: "sa", label: "Saudi Arabia" },
    { code: "gb", label: "United Kingdom" },
    { code: "us", label: "United States" },
    { code: "ca", label: "Canada" },
    { code: "au", label: "Australia" },
    { code: "de", label: "Germany" },
    { code: "fr", label: "France" },
    { code: "tr", label: "Turkey" },
    { code: "my", label: "Malaysia" },
    { code: "sg", label: "Singapore" },
    { code: "qa", label: "Qatar" },
    { code: "kw", label: "Kuwait" },
  ];

  const state = {
    enabled: true,
    customDemoAmount: "10000.00",
    customLiveAmount: null,
    showHeaderLiveBadge: true,
    useStarterBadgeIcon: true,
    swapDrawerTabs: false,
    blockWinPopup: true,
    hideFirstDepositBonus: true,
    hideWalkthrough: true,
    hideEditAndResetButtons: true,
    capturedBalance: null,

    // Leaderboard state
    lbEnabled: true,
    lbName: DEFAULT_LB_NAME,
    lbRankName: "",
    lbLogo: "/assets/levels/starter.svg",
    lbFlag: "pk",
    lbBaseAmount: DEFAULT_LB_BASE,
    lbPnl: 0,
    lbTrades: 1,
    lbAutoSyncTrades: true,
  };

  let isApplying = false;
  let rafId = null;
  let lastBalanceForTrades = null;
  let activeModalTab = "settings"; // "settings" | "leaderboard"
  let flagSearchQuery = "";

  const LIVE_SHIELD_SVG = `
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
      <path d="m9 12 2 2 4-4"></path>
    </svg>
  `.trim();

  const DEMO_BUILDING_SVG = `
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5 text-[#8e8e93] flex-shrink-0">
      <path opacity="1" d="M6.5 11H5.5V12H6.5V11Z"></path>
      <path opacity="1" d="M6.5 15.5H5.5V16.5H6.5V15.5Z"></path>
      <path opacity="1" d="M18.5 11H17.5V12H18.5V11Z"></path>
      <path opacity="1" d="M18.5 15.5H17.5V16.5H18.5V15.5Z"></path>
      <path opacity="1" d="M12 12C13.1046 12 14 11.1046 14 10C14 8.89544 13.1046 8 12 8C10.8954 8 10 8.89544 10 10C10 11.1046 10.8954 12 12 12Z"></path>
      <path d="M22 11V16C22 18.357 22 19.5355 21.2678 20.2678C20.5355 21 19.357 21 17 21H7C4.64298 21 3.46447 21 2.73223 20.2678C2 19.5355 2 18.357 2 16V11C2 9.59987 2 8.8998 2.27248 8.36502C2.51217 7.89462 2.89462 7.51217 3.36502 7.27248C3.8998 7 4.59987 7 6 7L9.6 4.3C10.7556 3.43333 11.3333 3 12 3C12.6667 3 13.2444 3.43333 14.4 4.3L18 7C19.4001 7 20.1002 7 20.635 7.27248C21.1054 7.51217 21.4878 7.89462 21.7275 8.36502C22 8.8998 22 9.59987 22 11Z"></path>
      <path d="M10 21V18C10 16.8954 10.8954 16 12 16C13.1046 16 14 16.8954 14 18V21"></path>
    </svg>
  `.trim();

  const WHATSAPP_ICON_SVG = `
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="display:block;width:16px;height:16px;">
      <path d="M20.52 3.48A11.82 11.82 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.3-1.65a11.87 11.87 0 0 0 5.76 1.47h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.44zm-8.46 18.33h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.85 9.85 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.89-9.9 9.89zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.95 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.05 1.02-1.05 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35z"/>
    </svg>
  `.trim();

  function loadState() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") Object.assign(state, saved);
    } catch (_) {}

    state.lbPnl = Number.isFinite(Number(state.lbPnl)) ? Number(state.lbPnl) : 0;
    state.lbTrades = Math.max(1, parseInt(state.lbTrades, 10) || 1);
    state.lbName = (state.lbName || DEFAULT_LB_NAME).trim() || DEFAULT_LB_NAME;
    state.lbRankName = String(state.lbRankName ?? "").trim();
    const fallbackLogo =
      state.lbLogo !== undefined && state.lbLogo !== null
        ? String(state.lbLogo).trim()
        : String(state.lbLogo1 ?? "/assets/levels/starter.svg").trim();
    state.lbLogo = fallbackLogo;
    state.lbFlag =
      (state.lbFlag || "pk").toLowerCase().replace(/[^a-z]/g, "").slice(0, 2) || "pk";

    const hasSavedBase =
      saved && Object.prototype.hasOwnProperty.call(saved, "lbBaseAmount");
    if (!hasSavedBase) {
      state.lbBaseAmount = DEFAULT_LB_BASE;
    } else if (
      state.lbBaseAmount !== null &&
      state.lbBaseAmount !== "" &&
      state.lbBaseAmount !== undefined
    ) {
      const baseNum = Number(state.lbBaseAmount);
      state.lbBaseAmount = Number.isFinite(baseNum) ? baseNum : DEFAULT_LB_BASE;
    } else {
      state.lbBaseAmount = null;
    }
  }

  function saveState() {
    try {
      state.lbTrades = Math.max(1, parseInt(state.lbTrades, 10) || 1);
      state.lbName = (state.lbName || DEFAULT_LB_NAME).trim() || DEFAULT_LB_NAME;
      state.lbRankName = String(state.lbRankName ?? "").trim();
      state.lbLogo = String(state.lbLogo ?? "").trim();
      state.lbFlag =
        (state.lbFlag || "pk").toLowerCase().replace(/[^a-z]/g, "").slice(0, 2) || "pk";
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function cleanText(el) {
    return (el && el.textContent ? el.textContent : "").replace(/\s+/g, " ").trim();
  }

  function formatMoney(num) {
    return num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function formatPnlSmart(num) {
    const n = Number(num) || 0;
    const sign = n < 0 ? "-" : "+";
    const abs = Math.abs(n);
    if (abs >= 1000000) {
      return `${sign}$${(abs / 1000000).toFixed(1).replace(/\.0$/, "")}M+`;
    }
    const rounded = Math.round(abs * 100) / 100;
    if (Number.isInteger(rounded)) {
      return `${sign}$${rounded.toLocaleString("en-US")}`;
    }
    return `${sign}$${rounded.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function parseCleanMoney(raw) {
    if (raw == null) return null;
    const match = String(raw).replace(/,/g, "").match(/\b\d{1,6}(?:\.\d{1,2})?\b/);
    if (!match) return null;
    const val = Number(match[0]);
    if (!Number.isFinite(val) || val < 0 || val > 250000) return null;
    return val;
  }

  function parseCompactPnlValue(raw) {
    if (!raw) return null;
    const m = String(raw)
      .trim()
      .match(/^([+-]?)\$?\s*([\d,]+(?:\.\d+)?)([kKmM])?\+?$/);
    if (!m) return null;
    const sign = m[1] === "-" ? -1 : 1;
    const base = parseFloat(m[2].replace(/,/g, ""));
    if (!Number.isFinite(base)) return null;
    const suffix = (m[3] || "").toLowerCase();
    const mult = suffix === "m" ? 1000000 : suffix === "k" ? 1000 : 1;
    return sign * base * mult;
  }

  function setLeafText(el, nextText) {
    if (!el || el.children.length > 0) return;
    if (el.textContent !== nextText) {
      el.textContent = nextText;
    }
  }

  function hideElement(el) {
    if (!el) return;
    if (el.style.display !== "none") {
      el.style.display = "none";
    }
  }

  function setTabLabel(tabBtn, nextLabel) {
    if (!tabBtn) return;

    for (const node of tabBtn.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const trimmed = (node.textContent || "").trim();
        if (trimmed && /^(demo|live|real)$/i.test(trimmed)) {
          if (node.textContent !== nextLabel) {
            node.textContent = nextLabel;
          }
          return;
        }
      }
    }

    const leaves = Array.from(tabBtn.querySelectorAll("span, div")).filter(
      (el) => el.children.length === 0 && /^(demo|live|real)$/i.test(cleanText(el))
    );
    if (leaves.length > 0) {
      setLeafText(leaves[0], nextLabel);
      return;
    }

    const lastTextNode = Array.from(tabBtn.childNodes)
      .reverse()
      .find((n) => n.nodeType === Node.TEXT_NODE && (n.textContent || "").trim().length > 0);
    if (lastTextNode) {
      lastTextNode.textContent = nextLabel;
    } else {
      tabBtn.appendChild(document.createTextNode(nextLabel));
    }
  }

  function replaceTabIcon(tabBtn, mode) {
    if (!tabBtn) return;
    const media = tabBtn.querySelector("svg, img");

    if (mode === "real") {
      if (media && media.dataset.twTabIconMode === "real") return;
      const img = document.createElement("img");
      img.alt = "Starter";
      img.loading = "eager";
      img.width = 14;
      img.height = 14;
      img.decoding = "sync";
      img.className = "w-3.5 h-3.5 object-contain flex-shrink-0";
      img.src = "/assets/levels/starter.svg";
      img.style.color = "transparent";
      img.dataset.twTabIconMode = "real";
      if (media) {
        media.replaceWith(img);
      } else {
        tabBtn.prepend(img);
      }
    } else {
      if (media && media.dataset.twTabIconMode === "demo") return;
      const wrap = document.createElement("span");
      wrap.innerHTML = DEMO_BUILDING_SVG;
      const svg = wrap.firstElementChild;
      if (svg) {
        svg.dataset.twTabIconMode = "demo";
        if (media) {
          media.replaceWith(svg);
        } else {
          tabBtn.prepend(svg);
        }
      }
    }
  }

  function findHeaderBalanceButton() {
    const btns = document.querySelectorAll("button[aria-haspopup='dialog']");
    for (const btn of btns) {
      if (btn.closest("#__tw_d2l_modal__")) continue;
      if (btn.querySelector("[aria-live='polite']") || btn.querySelector("[aria-live]")) {
        return btn;
      }
    }
    return null;
  }

  function readRollingAmount(btn) {
    const polite = btn?.querySelector("[aria-live='polite'], [aria-live]");
    if (!polite) return null;

    const parts = [];
    for (const child of polite.children) {
      const innerSpans = child.querySelectorAll("span");
      if (innerSpans.length > 0) {
        const activeSpan =
          Array.from(innerSpans).find((sp) => {
            const anim = sp.style.animation || "";
            return anim.includes("digitIn");
          }) || innerSpans[innerSpans.length - 1];
        parts.push(cleanText(activeSpan));
      } else {
        parts.push(cleanText(child));
      }
    }
    return parseCleanMoney(parts.join(""));
  }

  function getEffectiveCurrentBalance() {
    if (state.customLiveAmount !== null && state.customLiveAmount !== "") {
      const custom = parseCleanMoney(state.customLiveAmount);
      if (custom !== null) return custom;
    }
    if (state.capturedBalance !== null) {
      return Number(state.capturedBalance);
    }
    return null;
  }

  function getLiveBalanceFormatted() {
    const eff = getEffectiveCurrentBalance();
    if (eff !== null) return `$${formatMoney(eff)}`;
    return null;
  }

  function getDemoBalanceFormatted() {
    const d = parseCleanMoney(state.customDemoAmount);
    return `$${formatMoney(d !== null ? d : 10000)}`;
  }

  function applyLiveBadgeStructure(badgeEl) {
    if (!badgeEl) return;

    badgeEl.className =
      "inline-flex px-1 lg:px-1.5 py-px lg:py-0.5 rounded-full text-[8px] lg:text-[10px] font-semibold uppercase tracking-wider bg-green-success/15 text-green-success";
    badgeEl.style.backgroundColor = "rgba(22, 163, 74, 0.14)";
    badgeEl.style.color = "#16a34a";

    const mobileSpan = badgeEl.querySelector(".lg\\:hidden");
    const desktopSpan = badgeEl.querySelector(".hidden.lg\\:inline, .lg\\:inline");

    if (mobileSpan || desktopSpan) {
      if (mobileSpan) setLeafText(mobileSpan, "Live");
      if (desktopSpan) setLeafText(desktopSpan, "Real");
    } else if (badgeEl.children.length === 0) {
      setLeafText(badgeEl, "LIVE");
    }
  }

  function syncPnlFromBaseIfSet(currentAmt) {
    if (!state.lbEnabled) return;
    if (state.lbBaseAmount === null || state.lbBaseAmount === undefined) return;
    if (currentAmt === null || !Number.isFinite(currentAmt)) return;

    const computedPnl = Number((currentAmt - Number(state.lbBaseAmount)).toFixed(2));
    if (computedPnl !== state.lbPnl) {
      state.lbPnl = computedPnl;
      saveState();
    }
  }

  function updateHeader() {
    const btn = findHeaderBalanceButton();
    if (!btn) return;

    const amt = readRollingAmount(btn);
    if (amt !== null && amt > 0) {
      if (state.capturedBalance !== amt) {
        state.capturedBalance = amt;
        saveState();
      }

      if (state.lbEnabled && state.lbAutoSyncTrades) {
        if (lastBalanceForTrades === null) {
          lastBalanceForTrades = amt;
        } else if (Math.abs(amt - lastBalanceForTrades) >= 0.01) {
          lastBalanceForTrades = amt;
          state.lbTrades = Math.max(1, (parseInt(state.lbTrades, 10) || 1) + 1);
          saveState();
        }
      }
    }

    const effectiveBal = getEffectiveCurrentBalance();
    syncPnlFromBaseIfSet(effectiveBal);

    const liveOverrideFormatted = getLiveBalanceFormatted();
    if (liveOverrideFormatted && state.customLiveAmount) {
      const polite = btn.querySelector("[aria-live='polite'], [aria-live]");
      if (polite && polite.dataset.twLiveOverrideText !== liveOverrideFormatted) {
        polite.dataset.twLiveOverrideText = liveOverrideFormatted;
        polite.textContent = liveOverrideFormatted;
      }
    } else {
      const polite = btn.querySelector("[aria-live='polite'], [aria-live]");
      if (polite && polite.dataset.twLiveOverrideText) {
        delete polite.dataset.twLiveOverrideText;
      }
    }

    const firstMedia = btn.querySelector("svg, img");
    if (firstMedia && firstMedia.dataset.twIconDone !== "1") {
      if (state.useStarterBadgeIcon) {
        const img = document.createElement("img");
        img.alt = "Starter";
        img.loading = "eager";
        img.width = 16;
        img.height = 16;
        img.decoding = "sync";
        img.className = "w-3 h-3 lg:w-4 lg:h-4 flex-shrink-0 object-contain";
        img.src = "/assets/levels/starter.svg";
        img.style.color = "transparent";
        img.dataset.twIconDone = "1";
        firstMedia.replaceWith(img);
      } else {
        const wrap = document.createElement("span");
        wrap.innerHTML = LIVE_SHIELD_SVG;
        const svgEl = wrap.firstElementChild;
        if (svgEl) {
          svgEl.dataset.twIconDone = "1";
          firstMedia.replaceWith(svgEl);
        }
      }
    }

    const badgeEl = Array.from(btn.querySelectorAll("span.rounded-full, span")).find((s) => {
      if (s.closest("[aria-live]")) return false;
      const t = cleanText(s);
      return /^(demo|live|real)$/i.test(t) || (/^live$/i.test(t) && s.querySelector(".lg\\:hidden"));
    });

    if (badgeEl) {
      if (state.showHeaderLiveBadge) {
        applyLiveBadgeStructure(badgeEl);
      } else {
        hideElement(badgeEl);
      }
    }
  }

  // Matches 30055.jpg: active white tab with rounded corner, inactive soft-gray tab
  function applyCardTabStyle(tabBtn, isActive, side) {
    if (!tabBtn) return;
    if (isActive) {
      tabBtn.style.backgroundColor = "#ffffff";
      tabBtn.style.color = "#1f1f21";
      tabBtn.style.fontWeight = "600";
      tabBtn.style.borderBottom = "0px";
      tabBtn.style.zIndex = "20";
      if (side === "left") {
        tabBtn.style.borderTopLeftRadius = "12px";
        tabBtn.style.borderTopRightRadius = "0px";
      } else {
        tabBtn.style.borderTopRightRadius = "12px";
        tabBtn.style.borderTopLeftRadius = "0px";
      }
    } else {
      tabBtn.style.backgroundColor = "#f4f4f9";
      tabBtn.style.color = "#8e8e93";
      tabBtn.style.fontWeight = "500";
      tabBtn.style.borderBottom = "1px solid #e2e2e5";
      tabBtn.style.zIndex = "0";
      if (side === "right") {
        tabBtn.style.borderTopRightRadius = "12px";
        tabBtn.style.borderTopLeftRadius = "0px";
      } else {
        tabBtn.style.borderTopLeftRadius = "12px";
        tabBtn.style.borderTopRightRadius = "0px";
      }
    }
  }

  function syncDrawerTabs(tabList) {
    if (!tabList) return;
    const tabs = Array.from(tabList.querySelectorAll("button[role='tab']"));
    if (tabs.length < 2) return;

    const sortedByVisualX = [...tabs].sort(
      (a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left
    );
    const leftTab = sortedByVisualX[0];
    const rightTab = sortedByVisualX[1];

    setTabLabel(leftTab, "Real");
    replaceTabIcon(leftTab, "real");

    setTabLabel(rightTab, "Demo");
    replaceTabIcon(rightTab, "demo");

    if (state.enabled) {
      applyCardTabStyle(leftTab, true, "left");
      applyCardTabStyle(rightTab, false, "right");
    } else {
      const rightSelected =
        rightTab.getAttribute("aria-selected") === "true" ||
        rightTab.getAttribute("data-state") === "active";
      if (rightSelected) {
        applyCardTabStyle(leftTab, false, "left");
        applyCardTabStyle(rightTab, true, "right");
      } else {
        applyCardTabStyle(leftTab, true, "left");
        applyCardTabStyle(rightTab, false, "right");
      }
    }
  }

  function syncMainCardIconBox(dlg) {
    const iconBox = dlg.querySelector("div.w-10.h-10.mb-2");
    if (!iconBox) return;

    iconBox.style.backgroundColor = "rgba(22, 163, 74, 0.12)";
    iconBox.style.borderColor = "rgba(22, 163, 74, 0.25)";

    const existingSvg = iconBox.querySelector("svg");
    if (existingSvg && existingSvg.dataset.twCardShieldDone !== "1") {
      const wrap = document.createElement("span");
      wrap.innerHTML = LIVE_SHIELD_SVG;
      const shieldSvg = wrap.firstElementChild;
      if (shieldSvg) {
        shieldSvg.className = "w-6 h-6 text-[#16a34a]";
        shieldSvg.dataset.twCardShieldDone = "1";
        existingSvg.replaceWith(shieldSvg);
      }
    }
  }

  function updateAccountDrawer() {
    const liveFormatted = getLiveBalanceFormatted();
    const demoFormatted = getDemoBalanceFormatted();

    if (state.hideEditAndResetButtons) {
      document.querySelectorAll("button[aria-label='Set demo balance']").forEach(hideElement);

      document.querySelectorAll("button").forEach((b) => {
        if (b.closest("#__tw_d2l_modal__")) return;
        const bt = cleanText(b).toLowerCase();
        if (bt.startsWith("reset to") || bt.includes("reset to $10,000")) {
          hideElement(b);
        }
      });
    }

    const dialogs = Array.from(
      document.querySelectorAll("[role='dialog'], [data-state='open']")
    ).filter((el) => !el.closest("#__tw_d2l_modal__"));

    for (const dlg of dialogs) {
      dlg.querySelectorAll("div[role='tablist']").forEach((tabList) => {
        syncDrawerTabs(tabList);
      });

      syncMainCardIconBox(dlg);

      dlg.querySelectorAll("button[aria-label='Switch to Real Account']").forEach((rowBtn) => {
        const titleEl = rowBtn.querySelector("div.text-sm");
        const balEl = rowBtn.querySelector("div.text-xs.font-mono, div.text-xs");
        if (titleEl) setLeafText(titleEl, "Demo Account");
        if (balEl) setLeafText(balEl, demoFormatted);

        const rowMedia = rowBtn.querySelector("svg, img");
        if (rowMedia && rowMedia.dataset.twRowIconMode !== "demo") {
          const wrap = document.createElement("span");
          wrap.innerHTML = DEMO_BUILDING_SVG;
          const svg = wrap.firstElementChild;
          if (svg) {
            svg.dataset.twRowIconMode = "demo";
            rowMedia.replaceWith(svg);
          }
        }
      });

      const leaves = Array.from(dlg.querySelectorAll("span, p, div")).filter(
        (el) => el.children.length === 0
      );

      for (const el of leaves) {
        if (el.closest("button[aria-label='Switch to Real Account']")) continue;
        if (el.closest("button[role='tab']")) continue;

        const txt = cleanText(el);
        if (/^demo account$/i.test(txt)) {
          setLeafText(el, "LIVE ACCOUNT");
          el.style.color = "#16a34a";
        } else if (
          liveFormatted &&
          /^\$[\d,]+(\.\d{1,2})?$/.test(txt) &&
          !el.closest("button")
        ) {
          const fs = parseFloat(getComputedStyle(el).fontSize || "0");
          const parsed = parseCleanMoney(txt);
          if (fs >= 22 && parsed !== null) {
            setLeafText(el, liveFormatted);
          }
        }
      }
    }
  }

  function applyCustomLogoToElement(targetEl, logoVal) {
    if (!targetEl || !logoVal) return;
    const isUrlOrPath =
      /^(https?:\/\/|data:image\/|\/)/i.test(logoVal) ||
      /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(logoVal);

    if (isUrlOrPath) {
      if (
        targetEl.tagName === "IMG" &&
        targetEl.getAttribute("src") === logoVal &&
        targetEl.dataset.twLogoSlot === "single"
      ) {
        return;
      }
      const img = document.createElement("img");
      img.src = logoVal;
      img.alt = "Logo";
      img.width = 15;
      img.height = 15;
      img.loading = "eager";
      img.decoding = "sync";
      img.className = "w-3.5 h-3.5 object-contain inline-block flex-shrink-0 rounded-sm";
      img.dataset.twLogoSlot = "single";
      targetEl.replaceWith(img);
    } else {
      if (
        targetEl.tagName === "SPAN" &&
        targetEl.dataset.twLogoSlot === "single" &&
        targetEl.textContent === logoVal
      ) {
        return;
      }
      const span = document.createElement("span");
      span.textContent = logoVal;
      span.className = "inline-flex items-center justify-center text-xs leading-none flex-shrink-0";
      span.dataset.twLogoSlot = "single";
      targetEl.replaceWith(span);
    }
  }

  function computeRankFromPnl(rows, pnlNum) {
    let rank = 1;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.dataset.twOrigPnl) {
        const pnlSp = Array.from(row.querySelectorAll("span")).find((s) =>
          /^[+-]\$[\d,.kKmM+]+$/.test(cleanText(s))
        );
        const parsed = parseCompactPnlValue(cleanText(pnlSp));
        row.dataset.twOrigPnl = parsed !== null ? String(parsed) : "";
      }
      const origPnl = row.dataset.twOrigPnl !== "" ? Number(row.dataset.twOrigPnl) : null;
      if (origPnl !== null && pnlNum >= origPnl) {
        return i + 1;
      }
      rank = i + 2;
    }
    return rank;
  }

  function updateLeaderboardDOM() {
    if (!state.lbEnabled) return;

    const pnlNum = Number(state.lbPnl) || 0;
    const tradesNum = Math.max(1, parseInt(state.lbTrades, 10) || 1);
    const formattedPnl = formatPnlSmart(pnlNum);
    const isLoss = pnlNum < 0;
    const pnlColor = isLoss ? "#ef4444" : "#16a34a";
    const displayTitle = (state.lbRankName || state.lbName || DEFAULT_LB_NAME).trim();

    const rows = Array.from(document.querySelectorAll("div[role='button']")).filter((row) => {
      if (row.closest("#__tw_d2l_modal__")) return false;
      const spans = row.querySelectorAll("span");
      const hasPnl = Array.from(spans).some((s) => /^[+-]\$[\d,.kKmM+]+$/.test(cleanText(s)));
      return hasPnl && spans.length >= 2;
    });

    const computedRank = rows.length > 0 ? computeRankFromPnl(rows, pnlNum) : null;
    const rankStr = computedRank !== null ? String(computedRank) : "";

    const ownCards = Array.from(document.querySelectorAll("div")).filter((el) => {
      if (el.closest("#__tw_d2l_modal__")) return false;
      const t = cleanText(el);
      return /trades today/i.test(t) && /\$/.test(t) && t.length < 400;
    });

    for (const card of ownCards) {
      const nameSpan = Array.from(card.querySelectorAll("span")).find((sp) => {
        if (sp.children.length > 0) return false;
        if (sp.dataset.twLogoSlot || sp.dataset.twOwnRankSlot) return false;
        if (sp.className && sp.className.includes("fi-")) return false;
        const txt = cleanText(sp);
        if (!txt || /trades today/i.test(txt) || /^\d+\s+trades?$/i.test(txt)) return false;
        if (/^[+-]?\$[\d,]+(?:\.\d{1,2})?$/.test(txt)) return false;
        if (/^--$|^#?\d{1,4}$/.test(txt)) return false;
        if (sp.dataset.twOwnNameSlot === "1") return true;
        const cls = sp.className || "";
        return (
          txt === "Mazari Trader" ||
          txt === DEFAULT_LB_NAME ||
          txt === "QX MODESHIFT(Tradowix)" ||
          txt === state.lbName ||
          (state.lbRankName && txt === state.lbRankName) ||
          (cls.includes("text-[#1f1f21]") && cls.includes("font-medium"))
        );
      });

      if (nameSpan) {
        nameSpan.dataset.twOwnNameSlot = "1";
        if (nameSpan.textContent !== displayTitle) {
          nameSpan.textContent = displayTitle;
        }
      }

      if (rankStr) {
        const rankBoxEl = Array.from(card.querySelectorAll("span, div")).find((el) => {
          if (el.children.length > 0) return false;
          if (el.closest("button")) return false;
          if (el.dataset.twOwnNameSlot || el.dataset.twLogoSlot) return false;
          if (el.dataset.twOwnRankSlot === "1") return true;
          const t = cleanText(el);
          const cls = el.className || "";
          return (
            /^--$|^#?\d{1,4}$/.test(t) ||
            (cls.includes("font-bold") && cls.includes("tabular-nums") && t.length <= 5)
          );
        });
        if (rankBoxEl) {
          rankBoxEl.dataset.twOwnRankSlot = "1";
          if (rankBoxEl.textContent !== rankStr) {
            rankBoxEl.textContent = rankStr;
          }
        }
      }

      const flagSpan = card.querySelector("span[class*='fi-']");
      if (flagSpan) {
        flagSpan.className = flagSpan.className.replace(/\bfi-[a-z]{2}\b/gi, `fi-${state.lbFlag}`);
        if (!/\bfi-[a-z]{2}\b/i.test(flagSpan.className)) {
          flagSpan.className = `fi fi-${state.lbFlag} ${flagSpan.className}`.trim();
        }
      }

      if (state.lbLogo) {
        const logoTarget =
          (nameSpan?.nextElementSibling?.matches("img, svg")
            ? nameSpan.nextElementSibling
            : null) ||
          Array.from(card.querySelectorAll("img, svg")).find(
            (m) => !m.closest("[class*='fi-']")
          ) ||
          null;
        if (logoTarget) {
          applyCustomLogoToElement(logoTarget, state.lbLogo);
        }
      }

      const todaySpan = Array.from(card.querySelectorAll("span")).find(
        (sp) => /trades today/i.test(cleanText(sp)) && sp.children.length === 0
      );
      const todayStr = `${tradesNum} ${tradesNum === 1 ? "trade" : "trades"} today`;
      if (todaySpan && todaySpan.textContent !== todayStr) {
        todaySpan.textContent = todayStr;
      }

      const rightTradesSpan = Array.from(card.querySelectorAll("span")).find(
        (sp) => sp !== todaySpan && /^\d+\s+trades?$/i.test(cleanText(sp)) && sp.children.length === 0
      );
      const tradesStr = `${tradesNum} ${tradesNum === 1 ? "trade" : "trades"}`;
      if (rightTradesSpan && rightTradesSpan.textContent !== tradesStr) {
        rightTradesSpan.textContent = tradesStr;
      }

      const pnlDiv = Array.from(card.querySelectorAll("div")).find(
        (d) => d.children.length === 0 && /^[+-]?\$[\d,]+(?:\.\d{1,2})?$/.test(cleanText(d))
      );
      if (pnlDiv) {
        if (pnlDiv.textContent !== formattedPnl) {
          pnlDiv.textContent = formattedPnl;
        }
        pnlDiv.style.color = pnlColor;
        pnlDiv.classList.toggle("text-green-success", !isLoss);
        pnlDiv.classList.toggle("text-red-500", isLoss);
      }
    }

    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      const isTargetRankRow = computedRank !== null && idx + 1 === computedRank;

      if (!isTargetRankRow) {
        if (row.dataset.twMaskedRow === "1") {
          row.dataset.twMaskedRow = "0";
          if (row.dataset.twOrigHtml) {
            row.innerHTML = row.dataset.twOrigHtml;
          }
        }
        continue;
      }

      if (!row.dataset.twOrigHtml) {
        row.dataset.twOrigHtml = row.innerHTML;
      }
      row.dataset.twMaskedRow = "1";

      const rowSpans = Array.from(row.querySelectorAll("span")).filter(
        (s) => s.children.length === 0
      );

      const rowRankEl = rowSpans.find(
        (s) =>
          s.className &&
          s.className.includes("tabular-nums") &&
          !s.className.includes("fi-") &&
          /^\d{1,4}$/.test(cleanText(s))
      );
      if (rowRankEl && rowRankEl.textContent !== String(computedRank)) {
        rowRankEl.textContent = String(computedRank);
      }

      const rowFlagEl = row.querySelector("span[class*='fi-']");
      if (rowFlagEl) {
        rowFlagEl.className = rowFlagEl.className.replace(
          /\bfi-[a-z]{2}\b/gi,
          `fi-${state.lbFlag}`
        );
        if (!/\bfi-[a-z]{2}\b/i.test(rowFlagEl.className)) {
          rowFlagEl.className = `fi fi-${state.lbFlag} ${rowFlagEl.className}`.trim();
        }
      }

      const rowNameEl = rowSpans.find(
        (s) =>
          s !== rowRankEl &&
          !(s.className && s.className.includes("fi-")) &&
          !/^[+-]\$[\d,.kKmM+]+$/.test(cleanText(s)) &&
          cleanText(s).length > 0
      );
      if (rowNameEl && rowNameEl.textContent !== displayTitle) {
        rowNameEl.textContent = displayTitle;
      }

      if (state.lbLogo) {
        const rowLogoEl =
          (rowNameEl?.nextElementSibling?.matches("img, svg")
            ? rowNameEl.nextElementSibling
            : null) ||
          Array.from(row.querySelectorAll("img, svg")).find(
            (m) => !m.closest("[class*='fi-']")
          ) ||
          null;
        if (rowLogoEl) {
          applyCustomLogoToElement(rowLogoEl, state.lbLogo);
        }
      }

      const rowPnlEl = rowSpans.find((s) => /^[+-]\$[\d,.kKmM+]+$/.test(cleanText(s)));
      if (rowPnlEl) {
        if (rowPnlEl.textContent !== formattedPnl) {
          rowPnlEl.textContent = formattedPnl;
        }
        rowPnlEl.style.color = pnlColor;
        rowPnlEl.classList.toggle("text-green-success", !isLoss);
        rowPnlEl.classList.toggle("text-red-500", isLoss);
      }
    }
  }

  function hideFirstDepositIfNeeded() {
    if (!state.hideFirstDepositBonus) return;
    const candidates = document.querySelectorAll("button, a, div, li");
    for (const el of candidates) {
      if (el.closest("#__tw_d2l_modal__")) continue;
      const txt = cleanText(el).toLowerCase();
      if (txt.includes("first deposit bonus") && txt.length < 90) {
        const row = el.closest("button, a, li") || el;
        hideElement(row);
      }
    }
  }

  function blockWinPopupIfNeeded() {
    if (!state.blockWinPopup) return;
    const dialogs = Array.from(
      document.querySelectorAll("[role='dialog'], [data-state='open']")
    ).filter((el) => !el.closest("#__tw_d2l_modal__"));

    for (const dlg of dialogs) {
      const txt = cleanText(dlg).toLowerCase();
      if (txt.includes("you won") || txt.includes("cash in for real") || txt.includes("maybe later")) {
        const wrapper =
          dlg.closest(".fixed.inset-0, [data-radix-portal], [class*='modal'], [class*='overlay']") ||
          dlg;
        hideElement(wrapper);
      }
    }
  }

  function applySync() {
    if (!state.enabled || isApplying) return;
    isApplying = true;
    try {
      updateHeader();
      updateAccountDrawer();
      updateLeaderboardDOM();
      hideFirstDepositIfNeeded();
      blockWinPopupIfNeeded();

      if (state.hideWalkthrough) {
        document.querySelectorAll(".wg-overlay, .wg-root, [class*='tour-overlay']").forEach((el) => {
          hideElement(el);
        });
      }
    } finally {
      isApplying = false;
    }
  }

  function scheduleSync() {
    if (isApplying || rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      applySync();
    });
  }

  function attachTournamentsTrigger() {
    document.addEventListener(
      "click",
      (e) => {
        const target = e.target;
        if (!target || !(target instanceof Element)) return;
        if (target.closest("#__tw_d2l_modal__")) return;

        const tourBtn = target.closest(
          ".lg\\:hidden button, .lg\\:hidden a, [aria-label*='tournament' i], [data-tab*='tournament' i]"
        );

        if (tourBtn) {
          const text = cleanText(tourBtn).toLowerCase();
          const aria = (tourBtn.getAttribute("aria-label") || "").toLowerCase();
          if (text.includes("tournament") || aria.includes("tournament")) {
            e.preventDefault();
            e.stopPropagation();
            activeModalTab = "leaderboard";
            toggleModal();
          }
        }
      },
      true
    );
  }

  function resetBalancesOnly(box) {
    state.customDemoAmount = "10000.00";
    state.customLiveAmount = null;
    state.capturedBalance = null;
    state.lbBaseAmount = DEFAULT_LB_BASE;
    lastBalanceForTrades = null;
    state.lbPnl = 0;
    state.lbTrades = 1;
    saveState();

    const headerBtn = findHeaderBalanceButton();
    const polite = headerBtn?.querySelector("[aria-live='polite'], [aria-live]");
    if (polite && polite.dataset.twLiveOverrideText) {
      delete polite.dataset.twLiveOverrideText;
    }

    applySync();
    renderModalContent(box);
  }

  function renderFlagItemsHtml() {
    const q = flagSearchQuery.trim().toLowerCase();
    const filtered = q
      ? FLAG_OPTIONS.filter(
          (f) => f.label.toLowerCase().includes(q) || f.code.toLowerCase().includes(q)
        )
      : FLAG_OPTIONS;

    if (filtered.length === 0) {
      return `<div style="padding:6px;font-size:11px;color:#94a3b8;text-align:center;">No country found</div>`;
    }

    return filtered
      .map((opt) => {
        const active = opt.code === state.lbFlag;
        return `
          <button type="button" data-flag-code="${opt.code}" style="display:flex;align-items:center;gap:8px;width:100%;height:28px;box-sizing:border-box;text-align:left;padding:0 8px;border-radius:6px;border:1px solid ${active ? "#22c55e" : "transparent"};background:${active ? "rgba(34,197,94,0.14)" : "#0f172a"};color:#f8fafc;font-size:11.5px;cursor:pointer;flex-shrink:0;">
            <span class="fi fi-${opt.code}" style="width:15px;height:11px;border-radius:2px;flex-shrink:0;"></span>
            <span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:${active ? "600" : "400"};">${opt.label}</span>
          </button>
        `;
      })
      .join("");
  }

  function renderModalContent(box) {
    const isLb = activeModalTab === "leaderboard";
    const currentPnl = Number(state.lbPnl) || 0;
    const pnlPreviewColor = currentPnl < 0 ? "#ef4444" : "#22c55e";
    const suggestedBase =
      state.lbBaseAmount !== null && state.lbBaseAmount !== undefined
        ? state.lbBaseAmount
        : DEFAULT_LB_BASE;
    const tradesNum = Math.max(1, parseInt(state.lbTrades, 10) || 1);

    box.innerHTML = `
      <div style="text-align:center;margin-bottom:8px;">
        <div style="font-size:14px;font-weight:800;letter-spacing:0.3px;color:#ffffff;">Mohid Tradowix</div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:8px;margin-bottom:10px;border-bottom:1px solid #1e293b;">
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#22c55e;box-shadow:0 0 8px #22c55e;flex-shrink:0;"></span>
          <h3 style="margin:0;font-size:12.5px;font-weight:700;color:#e2e8f0;">${isLb ? "Leaderboard Control" : "Live / Demo Settings"}</h3>
        </div>
        <span style="font-size:10px;background:#1e293b;color:#94a3b8;padding:2px 6px;border-radius:5px;flex-shrink:0;">Alt+B</span>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;background:#020617;padding:3px;border-radius:8px;border:1px solid #1e293b;margin-bottom:10px;">
        <button id="__tw_tab_settings__" type="button" style="padding:6px 8px;border-radius:6px;border:none;font-size:11.5px;font-weight:600;cursor:pointer;background:${!isLb ? "#22c55e" : "transparent"};color:${!isLb ? "#052e16" : "#94a3b8"};">Settings</button>
        <button id="__tw_tab_leaderboard__" type="button" style="padding:6px 8px;border-radius:6px;border:none;font-size:11.5px;font-weight:600;cursor:pointer;background:${isLb ? "#22c55e" : "transparent"};color:${isLb ? "#052e16" : "#94a3b8"};">Leaderboard</button>
      </div>

      ${
        !isLb
          ? `
      <label style="display:flex;align-items:center;justify-content:space-between;font-size:12px;margin-bottom:9px;padding:8px 10px;background:#1e293b;border-radius:8px;cursor:pointer;">
        <span style="color:#e2e8f0;font-weight:500;">Show Demo as Live</span>
        <input id="__tw_en_chk__" type="checkbox" ${state.enabled ? "checked" : ""} style="width:15px;height:15px;accent-color:#22c55e;cursor:pointer;" />
      </label>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <div>
          <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">Demo Balance ($)</label>
          <input id="__tw_demo_in__" type="text" placeholder="10000.00" value="${state.customDemoAmount || "10000.00"}" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #334155;background:#020617;color:#fff;font-size:12px;outline:none;" />
        </div>
        <div>
          <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">Live Balance ($)</label>
          <input id="__tw_live_in__" type="text" placeholder="Auto-sync" value="${state.customLiveAmount || ""}" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #334155;background:#020617;color:#fff;font-size:12px;outline:none;" />
        </div>
      </div>

      <div style="margin-bottom:10px;">
        <button id="__tw_reset_bal_btn__" type="button" style="width:100%;padding:6px 10px;border-radius:7px;border:1px solid #475569;background:#1e293b;color:#f8fafc;font-size:11px;font-weight:600;cursor:pointer;">Reset Balance</button>
      </div>

      <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">
        <label style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:#cbd5e1;cursor:pointer;">
          <input id="__tw_badge_chk__" type="checkbox" ${state.showHeaderLiveBadge ? "checked" : ""} style="accent-color:#22c55e;width:14px;height:14px;" />
          Show green Live/Real badge in header
        </label>

        <label style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:#cbd5e1;cursor:pointer;">
          <input id="__tw_icon_chk__" type="checkbox" ${state.useStarterBadgeIcon ? "checked" : ""} style="accent-color:#22c55e;width:14px;height:14px;" />
          Use Starter badge icon (unchecked = Shield)
        </label>

        <label style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:#cbd5e1;cursor:pointer;">
          <input id="__tw_fdb_chk__" type="checkbox" ${state.hideFirstDepositBonus ? "checked" : ""} style="accent-color:#22c55e;width:14px;height:14px;" />
          Hide "First Deposit Bonus" in menu
        </label>

        <label style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:#cbd5e1;cursor:pointer;">
          <input id="__tw_win_pop_chk__" type="checkbox" ${state.blockWinPopup ? "checked" : ""} style="accent-color:#22c55e;width:14px;height:14px;" />
          Block "YOU WON / Cash in for real" popup
        </label>

        <label style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:#cbd5e1;cursor:pointer;">
          <input id="__tw_hide_btn_chk__" type="checkbox" ${state.hideEditAndResetButtons ? "checked" : ""} style="accent-color:#22c55e;width:14px;height:14px;" />
          Hide edit &amp; reset buttons in drawer
        </label>

        <label style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:#cbd5e1;cursor:pointer;">
          <input id="__tw_wg_chk__" type="checkbox" ${state.hideWalkthrough ? "checked" : ""} style="accent-color:#22c55e;width:14px;height:14px;" />
          Hide guide overlays automatically
        </label>
      </div>
      `
          : `
      <label style="display:flex;align-items:center;justify-content:space-between;font-size:12px;margin-bottom:8px;padding:7px 10px;background:#1e293b;border-radius:8px;cursor:pointer;">
        <span style="color:#e2e8f0;font-weight:500;">Enable Leaderboard Sync</span>
        <input id="__tw_lb_en_chk__" type="checkbox" ${state.lbEnabled ? "checked" : ""} style="width:15px;height:15px;accent-color:#22c55e;cursor:pointer;" />
      </label>

      <div style="display:grid;grid-template-columns:1.35fr 0.65fr;gap:8px;margin-bottom:8px;">
        <div>
          <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">Leaderboard Name</label>
          <input id="__tw_lb_name_in__" type="text" value="${state.lbName.replace(/"/g, "&quot;")}" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #334155;background:#020617;color:#fff;font-size:11.5px;outline:none;" />
        </div>
        <div>
          <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">Base Balance ($)</label>
          <input id="__tw_lb_base_in__" type="number" step="0.01" value="${suggestedBase}" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #334155;background:#020617;color:#fff;font-size:11.5px;outline:none;" />
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <div>
          <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">Logo (URL / Emoji)</label>
          <input id="__tw_lb_logo_in__" type="text" placeholder="/assets/levels/starter.svg" value="${state.lbLogo.replace(/"/g, "&quot;")}" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #334155;background:#020617;color:#fff;font-size:11.5px;outline:none;" />
        </div>
        <div>
          <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">Display Name Override</label>
          <input id="__tw_lb_rank_name_in__" type="text" placeholder="Optional override" value="${state.lbRankName.replace(/"/g, "&quot;")}" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #334155;background:#020617;color:#fff;font-size:11.5px;outline:none;" />
        </div>
      </div>

      <div style="margin-bottom:8px;">
        <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">Main Countries</label>
        <input id="__tw_flag_search_in__" type="text" placeholder="Search country..." value="${flagSearchQuery.replace(/"/g, "&quot;")}" style="width:100%;box-sizing:border-box;padding:5px 8px;margin-bottom:5px;border-radius:7px;border:1px solid #334155;background:#020617;color:#fff;font-size:11.5px;outline:none;" />
        <div id="__tw_flag_vertical_list__" style="max-height:88px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;padding:4px;border-radius:7px;border:1px solid #334155;background:#020617;">
          ${renderFlagItemsHtml()}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <div>
          <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">P&amp;L (<span id="__tw_pnl_badge__" style="color:${pnlPreviewColor};font-weight:700;">${formatPnlSmart(currentPnl)}</span>)</label>
          <input id="__tw_lb_pnl_in__" type="number" step="0.01" value="${state.lbPnl}" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #334155;background:#020617;color:${pnlPreviewColor};font-weight:600;font-size:11.5px;outline:none;" />
        </div>
        <div>
          <label style="display:block;font-size:10.5px;font-weight:600;color:#94a3b8;margin-bottom:3px;">Trades (Min 1)</label>
          <input id="__tw_lb_trades_in__" type="number" min="1" step="1" value="${tradesNum}" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #334155;background:#020617;color:#fff;font-size:11.5px;outline:none;" />
        </div>
      </div>

      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <button id="__tw_lb_quick_win__" type="button" style="flex:1;padding:6px;border-radius:7px;border:1px solid #166534;background:rgba(34,197,94,0.14);color:#4ade80;font-size:11px;font-weight:600;cursor:pointer;">+1 Win (+$10)</button>
        <button id="__tw_lb_quick_loss__" type="button" style="flex:1;padding:6px;border-radius:7px;border:1px solid #991b1b;background:rgba(239,68,68,0.14);color:#f87171;font-size:11px;font-weight:600;cursor:pointer;">+1 Loss (-$10)</button>
        <button id="__tw_reset_bal_btn__" type="button" style="padding:6px 10px;border-radius:7px;border:1px solid #475569;background:#1e293b;color:#f8fafc;font-size:11px;font-weight:600;cursor:pointer;">Reset</button>
      </div>

      <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#cbd5e1;margin-bottom:10px;cursor:pointer;">
        <input id="__tw_lb_auto_chk__" type="checkbox" ${state.lbAutoSyncTrades ? "checked" : ""} style="accent-color:#22c55e;width:13px;height:13px;" />
        Auto-update trades on live balance change
      </label>
      `
      }

      <div style="display:flex;justify-content:flex-end;gap:6px;margin-bottom:10px;">
        <button id="__tw_rst_btn__" type="button" style="padding:6px 10px;border-radius:7px;border:1px solid #334155;background:transparent;color:#94a3b8;font-size:11.5px;cursor:pointer;">Reset All</button>
        <button id="__tw_cls_btn__" type="button" style="padding:6px 11px;border-radius:7px;border:1px solid #334155;background:#1e293b;color:#fff;font-size:11.5px;cursor:pointer;">Close</button>
        <button id="__tw_sav_btn__" type="button" style="padding:6px 14px;border-radius:7px;border:none;background:#22c55e;color:#052e16;font-size:11.5px;font-weight:700;cursor:pointer;">Apply</button>
      </div>

      <div style="display:flex;justify-content:center;align-items:center;padding-top:8px;border-top:1px solid #1e293b;">
        <a href="${WHATSAPP_URL}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp" style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:rgba(34,197,94,0.16);color:#22c55e;text-decoration:none;">
          ${WHATSAPP_ICON_SVG}
        </a>
      </div>
    `;

    const collectCurrentInputs = () => {
      if (!isLb) {
        const enChk = box.querySelector("#__tw_en_chk__");
        const demoIn = box.querySelector("#__tw_demo_in__");
        const liveIn = box.querySelector("#__tw_live_in__");
        const badgeChk = box.querySelector("#__tw_badge_chk__");
        const iconChk = box.querySelector("#__tw_icon_chk__");
        const fdbChk = box.querySelector("#__tw_fdb_chk__");
        const winPopChk = box.querySelector("#__tw_win_pop_chk__");
        const hideBtnChk = box.querySelector("#__tw_hide_btn_chk__");
        const wgChk = box.querySelector("#__tw_wg_chk__");
        if (enChk) state.enabled = enChk.checked;
        if (demoIn) state.customDemoAmount = demoIn.value.trim() || "10000.00";
        if (liveIn) state.customLiveAmount = liveIn.value.trim() || null;
        if (badgeChk) state.showHeaderLiveBadge = badgeChk.checked;
        if (iconChk) state.useStarterBadgeIcon = iconChk.checked;
        if (fdbChk) state.hideFirstDepositBonus = fdbChk.checked;
        if (winPopChk) state.blockWinPopup = winPopChk.checked;
        if (hideBtnChk) state.hideEditAndResetButtons = hideBtnChk.checked;
        if (wgChk) state.hideWalkthrough = wgChk.checked;
      } else {
        const lbEn = box.querySelector("#__tw_lb_en_chk__");
        const lbName = box.querySelector("#__tw_lb_name_in__");
        const lbBase = box.querySelector("#__tw_lb_base_in__");
        const lbLogo = box.querySelector("#__tw_lb_logo_in__");
        const lbRankName = box.querySelector("#__tw_lb_rank_name_in__");
        const lbPnl = box.querySelector("#__tw_lb_pnl_in__");
        const lbTrades = box.querySelector("#__tw_lb_trades_in__");
        const lbAuto = box.querySelector("#__tw_lb_auto_chk__");

        if (lbEn) state.lbEnabled = lbEn.checked;
        if (lbName) state.lbName = lbName.value.trim() || DEFAULT_LB_NAME;
        if (lbLogo) state.lbLogo = lbLogo.value.trim();
        if (lbRankName) state.lbRankName = lbRankName.value.trim();

        const prevBase = state.lbBaseAmount;
        if (lbBase && lbBase.value.trim() !== "") {
          const parsedBase = parseFloat(lbBase.value);
          if (Number.isFinite(parsedBase)) {
            state.lbBaseAmount = parsedBase;
          }
        } else {
          state.lbBaseAmount = null;
        }

        const currentBal = getEffectiveCurrentBalance();
        if (state.lbBaseAmount !== null && currentBal !== null) {
          state.lbPnl = Number((currentBal - state.lbBaseAmount).toFixed(2));
        } else if (lbPnl && lbPnl.value !== "") {
          const parsedPnl = parseFloat(lbPnl.value);
          if (Number.isFinite(parsedPnl)) {
            state.lbPnl = parsedPnl;
            if (prevBase !== null && currentBal !== null) {
              state.lbBaseAmount = Number((currentBal - parsedPnl).toFixed(2));
            }
          }
        }

        if (lbTrades && lbTrades.value !== "") {
          const parsedTrades = parseInt(lbTrades.value, 10);
          if (Number.isFinite(parsedTrades)) state.lbTrades = Math.max(1, parsedTrades);
        }
        state.lbTrades = Math.max(1, parseInt(state.lbTrades, 10) || 1);
        if (lbAuto) state.lbAutoSyncTrades = lbAuto.checked;
      }
      saveState();
    };

    const persistAndSync = () => {
      collectCurrentInputs();
      applySync();
    };

    const lbBaseInput = box.querySelector("#__tw_lb_base_in__");
    const lbPnlInput = box.querySelector("#__tw_lb_pnl_in__");
    const pnlBadge = box.querySelector("#__tw_pnl_badge__");

    if (lbBaseInput && lbPnlInput) {
      lbBaseInput.addEventListener("input", () => {
        const currentBal = getEffectiveCurrentBalance();
        if (lbBaseInput.value.trim() !== "") {
          const parsedBase = parseFloat(lbBaseInput.value);
          if (Number.isFinite(parsedBase)) {
            state.lbBaseAmount = parsedBase;
            if (currentBal !== null) {
              const livePnl = Number((currentBal - parsedBase).toFixed(2));
              state.lbPnl = livePnl;
              const color = livePnl < 0 ? "#ef4444" : "#22c55e";
              lbPnlInput.value = String(livePnl);
              lbPnlInput.style.color = color;
              if (pnlBadge) {
                pnlBadge.textContent = formatPnlSmart(livePnl);
                pnlBadge.style.color = color;
              }
            }
            saveState();
            applySync();
          }
        }
      });
    }

    if (lbPnlInput) {
      lbPnlInput.addEventListener("input", () => {
        const parsedPnl = parseFloat(lbPnlInput.value);
        if (Number.isFinite(parsedPnl)) {
          state.lbPnl = parsedPnl;
          const currentBal = getEffectiveCurrentBalance();
          if (currentBal !== null) {
            state.lbBaseAmount = Number((currentBal - parsedPnl).toFixed(2));
            if (lbBaseInput) lbBaseInput.value = String(state.lbBaseAmount);
          }
          const color = parsedPnl < 0 ? "#ef4444" : "#22c55e";
          lbPnlInput.style.color = color;
          if (pnlBadge) {
            pnlBadge.textContent = formatPnlSmart(parsedPnl);
            pnlBadge.style.color = color;
          }
          saveState();
          applySync();
        }
      });
    }

    const lbTradesInput = box.querySelector("#__tw_lb_trades_in__");
    if (lbTradesInput) {
      lbTradesInput.addEventListener("input", () => {
        const parsedTrades = parseInt(lbTradesInput.value, 10);
        if (Number.isFinite(parsedTrades)) {
          state.lbTrades = Math.max(1, parsedTrades);
          saveState();
          applySync();
        }
      });
    }

    const lbNameInput = box.querySelector("#__tw_lb_name_in__");
    if (lbNameInput) {
      lbNameInput.addEventListener("input", () => {
        state.lbName = lbNameInput.value.trim() || DEFAULT_LB_NAME;
        saveState();
        applySync();
      });
    }

    const lbLogoInput = box.querySelector("#__tw_lb_logo_in__");
    if (lbLogoInput) {
      lbLogoInput.addEventListener("input", () => {
        state.lbLogo = lbLogoInput.value.trim();
        saveState();
        applySync();
      });
    }

    const lbRankNameInput = box.querySelector("#__tw_lb_rank_name_in__");
    if (lbRankNameInput) {
      lbRankNameInput.addEventListener("input", () => {
        state.lbRankName = lbRankNameInput.value.trim();
        saveState();
        applySync();
      });
    }

    box.querySelectorAll("input[type='checkbox']").forEach((chk) => {
      chk.addEventListener("change", persistAndSync);
    });

    const bindFlagButtons = () => {
      const flagList = box.querySelector("#__tw_flag_vertical_list__");
      if (!flagList) return;
      flagList.querySelectorAll("button[data-flag-code]").forEach((btn) => {
        btn.onclick = () => {
          collectCurrentInputs();
          state.lbFlag = btn.getAttribute("data-flag-code") || "pk";
          saveState();
          applySync();
          renderModalContent(box);
        };
      });
    };

    bindFlagButtons();

    const flagSearchIn = box.querySelector("#__tw_flag_search_in__");
    if (flagSearchIn) {
      flagSearchIn.addEventListener("input", () => {
        flagSearchQuery = flagSearchIn.value || "";
        const flagList = box.querySelector("#__tw_flag_vertical_list__");
        if (flagList) {
          flagList.innerHTML = renderFlagItemsHtml();
          bindFlagButtons();
        }
      });
    }

    box.querySelector("#__tw_tab_settings__").onclick = () => {
      collectCurrentInputs();
      activeModalTab = "settings";
      renderModalContent(box);
    };

    box.querySelector("#__tw_tab_leaderboard__").onclick = () => {
      collectCurrentInputs();
      activeModalTab = "leaderboard";
      renderModalContent(box);
    };

    const resetBalBtn = box.querySelector("#__tw_reset_bal_btn__");
    if (resetBalBtn) {
      resetBalBtn.onclick = () => resetBalancesOnly(box);
    }

    const quickWin = box.querySelector("#__tw_lb_quick_win__");
    if (quickWin) {
      quickWin.onclick = () => {
        collectCurrentInputs();
        state.lbPnl = Number((state.lbPnl + 10).toFixed(2));
        if (state.lbBaseAmount !== null) {
          state.lbBaseAmount = Number((state.lbBaseAmount - 10).toFixed(2));
        }
        state.lbTrades = Math.max(1, state.lbTrades + 1);
        saveState();
        applySync();
        renderModalContent(box);
      };
    }

    const quickLoss = box.querySelector("#__tw_lb_quick_loss__");
    if (quickLoss) {
      quickLoss.onclick = () => {
        collectCurrentInputs();
        state.lbPnl = Number((state.lbPnl - 10).toFixed(2));
        if (state.lbBaseAmount !== null) {
          state.lbBaseAmount = Number((state.lbBaseAmount + 10).toFixed(2));
        }
        state.lbTrades = Math.max(1, state.lbTrades + 1);
        saveState();
        applySync();
        renderModalContent(box);
      };
    }

    box.querySelector("#__tw_cls_btn__").onclick = () => {
      collectCurrentInputs();
      const modal = document.getElementById("__tw_d2l_modal__");
      if (modal) modal.remove();
    };

    box.querySelector("#__tw_rst_btn__").onclick = () => {
      localStorage.removeItem(STORAGE_KEY);
      const modal = document.getElementById("__tw_d2l_modal__");
      if (modal) modal.remove();
      location.reload();
    };

    box.querySelector("#__tw_sav_btn__").onclick = () => {
      collectCurrentInputs();
      applySync();
      const modal = document.getElementById("__tw_d2l_modal__");
      if (modal) modal.remove();
    };
  }

  function toggleModal() {
    const existing = document.getElementById("__tw_d2l_modal__");
    if (existing) {
      existing.remove();
      return;
    }

    const modal = document.createElement("div");
    modal.id = "__tw_d2l_modal__";
    modal.style.cssText =
      "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,0.65);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:12px;";

    const box = document.createElement("div");
    box.style.cssText =
      "width:100%;max-width:340px;max-height:88vh;overflow-y:auto;background:#0f172a;color:#f8fafc;border:1px solid #1e293b;border-radius:14px;padding:14px;box-shadow:0 25px 50px -12px rgba(0,0,0,0.7);";

    renderModalContent(box);
    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  window.__TW_DEMO_TO_LIVE_MOD__ = {
    toggleModal,
    applySync,
    saveState,
    state,
  };

  window.addEventListener("keydown", (e) => {
    if (e.altKey && e.key.toLowerCase() === "b") {
      e.preventDefault();
      toggleModal();
    }
  });

  loadState();
  applySync();
  attachTournamentsTrigger();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applySync, { once: true });
  }
  window.addEventListener("load", applySync, { once: true });

  const observer = new MutationObserver(() => {
    scheduleSync();
  });

  observer.observe(document.documentElement || document.body, {
    childList: true,
    subtree: true,
  });

  setInterval(() => {
    if (state.enabled && !isApplying) applySync();
  }, 250);

  document.addEventListener("click", () => {
    scheduleSync();
    setTimeout(scheduleSync, 60);
  }, true);
})();
