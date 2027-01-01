(function (root) {
  var AUTH_HOST = "crm.scalepoint-ventures.com";
  var AUTH_HOST_SUFFIX = ".crm.scalepoint-ventures.com";
  var AUTH_ORIGIN = "https://crm.scalepoint-ventures.com";
  var APP_ORIGIN = "https://app.crm.scalepoint-ventures.com";
  var ACCOUNT_PANEL_ID = "spv-native-account-panel";
  var STYLE_ID = "spv-native-workspace-style";
  var LANDING_PATH = "/objects/opportunities";
  var ACCOUNT_DELETION_URL = "https://crm.scalepoint-ventures.com/account-deletion";
  var LEGAL = {
    privacy: "https://scalepoint-ventures.com/growthos/legal/privacy",
    terms: "https://scalepoint-ventures.com/growthos/legal/terms",
    support: "https://scalepoint-ventures.com/growthos/crm/faq",
  };
  var started = false;
  var landed = false;
  var historyHooked = false;

  function cap() {
    return root.Capacitor;
  }

  function isNative() {
    try {
      if (cap() && typeof cap().isNativePlatform === "function") {
        return cap().isNativePlatform();
      }
    } catch (e) {}
    try {
      return /GrowthOSCRMNative/i.test((root.navigator && root.navigator.userAgent) || "");
    } catch (e2) {
      return false;
    }
  }

  function currentUrl() {
    try {
      var href = (root.location && root.location.href) || AUTH_ORIGIN + "/";
      return new URL(href, AUTH_ORIGIN);
    } catch (e) {
      return new URL(AUTH_ORIGIN + "/");
    }
  }

  function isCrmHost(host) {
    var normalized = String(host || "").toLowerCase();
    if (normalized === AUTH_HOST) return true;
    return (
      normalized.length > AUTH_HOST_SUFFIX.length &&
      normalized.slice(-AUTH_HOST_SUFFIX.length) === AUTH_HOST_SUFFIX
    );
  }

  function isWorkspaceHost(host) {
    var normalized = String(host || "").toLowerCase();
    return (
      normalized !== AUTH_HOST &&
      normalized.length > AUTH_HOST_SUFFIX.length &&
      normalized.slice(-AUTH_HOST_SUFFIX.length) === AUTH_HOST_SUFFIX
    );
  }

  function isLoginPath(pathname) {
    if (root.SPVAppPreferences && root.SPVAppPreferences.isLoginPath) {
      return root.SPVAppPreferences.isLoginPath(pathname);
    }
    var path = String(pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
    if (path === "/" || path === "/welcome") return true;
    return /sign-?in|sign-?up|login|\/auth|verify|invite|reset-password|onboarding/.test(path);
  }

  function locale() {
    if (root.SPVAppPreferences && root.SPVAppPreferences.detectLocale) {
      return root.SPVAppPreferences.detectLocale();
    }
    try {
      var lang =
        (root.document && root.document.documentElement && root.document.documentElement.lang) ||
        (root.navigator && root.navigator.language) ||
        "en";
      return String(lang).toLowerCase().indexOf("de") === 0 ? "de" : "en";
    } catch (e) {
      return "en";
    }
  }

  function isNarrowViewport() {
    try {
      if (isNative()) return true;
      var width =
        (root.innerWidth || 0) ||
        (root.document && root.document.documentElement && root.document.documentElement.clientWidth) ||
        0;
      return width > 0 && width <= 1400;
    } catch (e) {
      return true;
    }
  }

  function isProfilePath(pathname) {
    var path = String(pathname || "/").toLowerCase();
    return path === "/settings/profile" || path.indexOf("/settings/profile/") === 0;
  }

  function copy() {
    return locale() === "de"
      ? {
          account: "Konto",
          language: "Sprache",
          signOut: "Abmelden",
          privacy: "Datenschutz",
          terms: "AGB",
          support: "Support",
          deleteAccount: "Konto löschen",
          search: "Suche",
          searchPlaceholder: "Deals, Kontakte filtern…",
          searchAll: "CRM-Suche",
          searchClose: "Schließen",
          call: "Anrufen",
          email: "E-Mail",
          note: "Notiz",
          untitledTask: "Offene Aufgabe",
          notSet: "Nicht gesetzt",
          stage: "Phase",
          changeStage: "Phase ändern",
          soloPlan: "Solo-Plan",
          soloBody: "Solo-Abo in der App. Team-Pläne bleiben im Web.",
          monthly: "Monatlich",
          yearly: "Jährlich",
          monthlyPrice: "14,99 €/Monat",
          yearlyPrice: "149,99 €/Jahr",
          soloActive: "Solo aktiv",
          restore: "Käufe wiederherstellen",
          managed: "Vom Unternehmensadministrator im Web verwaltet",
        }
      : {
          account: "Account",
          language: "Language",
          signOut: "Sign out",
          privacy: "Privacy",
          terms: "Terms",
          support: "Support",
          deleteAccount: "Delete account",
          search: "Search",
          searchPlaceholder: "Filter deals, contacts…",
          searchAll: "CRM search",
          searchClose: "Close",
          call: "Call",
          email: "Email",
          note: "Note",
          untitledTask: "Open task",
          notSet: "Not set",
          stage: "Stage",
          changeStage: "Change stage",
          soloPlan: "Solo Plan",
          soloBody: "Solo subscription in the app. Team plans stay on the web.",
          monthly: "Monthly",
          yearly: "Yearly",
          monthlyPrice: "€14.99/month",
          yearlyPrice: "€149.99/year",
          soloActive: "Solo active",
          restore: "Restore Purchases",
          managed: "Managed on web by company admin",
        };
  }

  function injectStyle() {
    if (!root.document || root.document.getElementById(STYLE_ID)) return;
    var style = root.document.createElement("style");
    style.id = STYLE_ID;
    style.textContent =
      "#" + ACCOUNT_PANEL_ID + "{margin:12px 12px 16px;padding:16px;border-radius:16px;background:#F5F5F0;border:1px solid rgba(17,30,50,0.12);color:#111E32;font:500 15px/1.4 Inter,system-ui,sans-serif}" +
      "#" + ACCOUNT_PANEL_ID + "[hidden]{display:none!important}" +
      "#" + ACCOUNT_PANEL_ID + " h2{margin:0 0 12px;font:700 18px/1.3 Inter,system-ui,sans-serif}" +
      "#" + ACCOUNT_PANEL_ID + " .spv-account-row{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}" +
      "#" + ACCOUNT_PANEL_ID + " button,#" + ACCOUNT_PANEL_ID + " a{min-height:44px;min-width:44px;display:inline-flex;align-items:center;justify-content:center;padding:10px 14px;border-radius:12px;text-decoration:none;font:650 15px/1.2 Inter,system-ui,sans-serif}" +
      "#" + ACCOUNT_PANEL_ID + " button{border:1px solid rgba(17,30,50,0.16);background:#fff;color:#111E32}" +
      "#" + ACCOUNT_PANEL_ID + " button[aria-pressed='true']{background:#14B8A6;border-color:#14B8A6;color:#fff}" +
      "#" + ACCOUNT_PANEL_ID + " .spv-account-signout{width:100%;background:#111E32;color:#fff;border-color:#111E32}" +
      "#" + ACCOUNT_PANEL_ID + " a{color:#0F766E}" +
      "html.growth-os-native.spv-native-bottom-nav body,html.growth-os-native.spv-native-bottom-nav #root{padding-bottom:calc(104px + env(safe-area-inset-bottom,0px))!important;scroll-padding-bottom:calc(104px + env(safe-area-inset-bottom,0px))}" +
      "html.growth-os-native.spv-mobile-sidebar-dismissed [data-spv-mobile-sidebar='true']:not([id^='spv-']):not([id^='spv-'] *){display:none!important;visibility:hidden!important;pointer-events:none!important}" +
      "@media (min-width:768px){#spv-native-mobile-cards{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;max-width:calc(100vw - 64px);box-sizing:border-box;padding:0 20px calc(120px + env(safe-area-inset-bottom,0px))}}" +
      "html.growth-os-native #spv-native-bottom-nav:not([hidden]){display:flex!important;visibility:visible!important;pointer-events:auto!important}" +
      "#spv-native-search{position:fixed;top:calc(8px + env(safe-area-inset-top,0px));right:calc(58px + env(safe-area-inset-right,0px));z-index:2147483644;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;height:44px;padding:0 10px;border:1px solid rgba(17,30,50,0.16);border-radius:12px;background:#f5f5f0;color:#111e32;font:700 13px/1 Inter,system-ui,sans-serif}" +
      "#spv-native-search[hidden]{display:none!important}" +
      "#spv-native-quick-actions{position:fixed;left:12px;right:12px;bottom:calc(72px + env(safe-area-inset-bottom,0px));z-index:2147483644;display:flex;gap:8px;padding:8px;border-radius:16px;background:#f5f5f0;border:1px solid rgba(17,30,50,0.12)}" +
      "#spv-native-quick-actions[hidden]{display:none!important}" +
      "#spv-native-quick-actions button,#spv-native-quick-actions a{flex:1 1 0;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;padding:10px 8px;border-radius:12px;border:1px solid rgba(17,30,50,0.16);background:#fff;color:#111e32;text-decoration:none;font:650 14px/1.2 Inter,system-ui,sans-serif}" +
      "#spv-native-solo-card{margin:0 0 12px;padding:14px;border-radius:14px;background:#fff;border:1px solid rgba(17,30,50,0.14);color:#111e32}" +
      "#spv-native-solo-card button{min-width:44px;min-height:44px}" +
      "#spv-native-solo-card .spv-solo-prices{margin:0 0 10px;padding:0 0 0 18px;color:#111e32}" +
      "#spv-native-solo-card .spv-solo-badge{display:inline-flex;align-items:center;min-height:28px;margin:0 0 8px;padding:4px 10px;border-radius:999px;background:#14B8A6;color:#fff;font:700 12px/1.2 Inter,system-ui,sans-serif}" +
      "#spv-native-solo-card [data-spv-account='restore-purchases']{display:inline-flex!important;visibility:visible!important;min-width:44px;min-height:44px}" +
      "#spv-native-solo-card .spv-solo-period{display:block;font:650 13px/1.2 Inter,system-ui,sans-serif;color:#3d4a5c}" +
      "#spv-native-mobile-search-bar{position:fixed;top:calc(8px + env(safe-area-inset-top,0px));left:8px;right:8px;z-index:2147483645;display:flex;align-items:center;gap:8px;padding:8px;border-radius:14px;background:#f5f5f0;border:1px solid rgba(17,30,50,0.16);box-shadow:0 8px 24px rgba(17,30,50,0.12)}" +
      "#spv-native-mobile-search-bar[hidden]{display:none!important}" +
      "#spv-native-mobile-search-bar input[type='search']{flex:1 1 auto;min-width:0;width:100%;min-height:44px;height:44px;padding:0 12px;border:1px solid rgba(17,30,50,0.16);border-radius:12px;background:#fff;color:#111e32;font:500 16px/1.2 Inter,system-ui,sans-serif}" +
      "#spv-native-mobile-search-bar button{min-width:44px;min-height:44px;padding:0 12px;border:1px solid rgba(17,30,50,0.16);border-radius:12px;background:#fff;color:#111e32;font:650 13px/1.2 Inter,system-ui,sans-serif}" +
      "#spv-native-mobile-cards{position:relative;z-index:2;display:flex;flex-direction:column;gap:10px;width:100%;box-sizing:border-box;margin:8px 0 0;padding:0 12px calc(120px + env(safe-area-inset-bottom,0px))}" +
      "#spv-native-mobile-cards[hidden]{display:none!important}" +
      "#spv-native-mobile-cards .spv-mobile-card{display:flex;flex-direction:column;gap:8px;min-height:44px;padding:14px;border:1px solid rgba(17,30,50,0.18);border-radius:14px;background:#fff;color:#111e32;text-align:left;box-shadow:0 1px 2px rgba(17,30,50,0.08)}" +
      "#spv-native-mobile-cards .spv-mobile-card[hidden]{display:none!important}" +
      "#spv-native-mobile-cards .spv-mobile-card-title{margin:0;color:#111e32;font:700 16px/1.3 Inter,system-ui,sans-serif}" +
      "#spv-native-mobile-cards .spv-mobile-card-subtitle{margin:0;color:#3d4a5c;font:500 14px/1.35 Inter,system-ui,sans-serif}" +
      "#spv-native-mobile-cards .spv-mobile-card-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px}" +
      "#spv-native-mobile-cards .spv-mobile-stage-chip{min-width:44px;min-height:44px;padding:8px 12px;border:0;border-radius:999px;background:#0f766e;color:#fff!important;font:700 13px/1.2 Inter,system-ui,sans-serif}" +
      "#spv-native-stage-sheet{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:flex-end;background:rgba(17,30,50,0.45)}" +
      "#spv-native-stage-sheet[hidden]{display:none!important}" +
      "#spv-native-stage-sheet .spv-stage-sheet-panel{width:100%;max-height:78vh;overflow:auto;padding:12px 12px calc(20px + env(safe-area-inset-bottom,0px));border-radius:18px 18px 0 0;background:#f5f5f0;color:#111e32}" +
      "#spv-native-stage-sheet h2{margin:4px 4px 12px;font:700 18px/1.3 Inter,system-ui,sans-serif}" +
      "#spv-native-stage-sheet button{display:flex;align-items:center;width:100%;min-height:44px;margin:0 0 8px;padding:10px 14px;border:1px solid rgba(17,30,50,0.16);border-radius:12px;background:#fff;color:#111e32;font:650 15px/1.2 Inter,system-ui,sans-serif;text-align:left}" +
      "#spv-native-stage-sheet button[aria-pressed='true']{background:#0f766e;border-color:#0f766e;color:#fff}" +
      "@media (max-width:1400px){html.growth-os-native .rdg-row,html.growth-os-native div.table-row,html.growth-os-native [data-table-row],html.growth-os-native [data-testid^='row-id-'],html.growth-os-native .record-board-card,html.growth-os-native [data-spv-mobile-card='true']{display:flex;flex-direction:column;gap:6px;padding:14px;border:1px solid rgba(17,30,50,0.18);border-radius:14px;background:#fff;color:#111e32}}" +
      "html.growth-os-native.spv-mobile-cards-active [data-spv-mobile-source='true'],html.growth-os-native.spv-mobile-cards-active [data-spv-mobile-list='true'][data-spv-mobile-source='true'],html.growth-os-native.spv-mobile-cards-active .table-row[data-spv-mobile-source='true'],html.growth-os-native.spv-mobile-cards-active [data-testid^='row-id-'][data-spv-mobile-source='true']{display:none!important;height:0!important;min-height:0!important;margin:0!important;padding:0!important;overflow:hidden!important}" +
      "html.growth-os-native [data-spv-empty-field='true']{color:#64748b!important}" +
      "html.growth-os-native [data-spv-note-card='true']{background:#fff!important;color:#111e32!important;border:1px solid rgba(17,30,50,0.14)!important}" +
      "html.growth-os-native [data-spv-note-card='true'] *{color:#111e32!important}";
    (root.document.head || root.document.documentElement).appendChild(style);
  }

  function queryAll(selector) {
    if (!root.document || !root.document.querySelectorAll) return [];
    try {
      return Array.prototype.slice.call(root.document.querySelectorAll(selector));
    } catch (e) {
      return [];
    }
  }

  function clickNode(node) {
    if (!node) return false;
    try {
      if (typeof node.click === "function") {
        node.click();
        return true;
      }
    } catch (e) {}
    return false;
  }

  function nodeId(node) {
    if (!node) return "";
    if (node.id) return String(node.id);
    if (node.getAttribute) return String(node.getAttribute("id") || "");
    return "";
  }

  function attributeNames(node) {
    var names = [];
    if (!node) return names;
    if (node.attributes && node.attributes.length) {
      for (var i = 0; i < node.attributes.length; i++) {
        var attr = node.attributes[i];
        if (attr && attr.name) names.push(String(attr.name));
      }
    }
    if (node.attrs) {
      for (var key in node.attrs) {
        if (Object.prototype.hasOwnProperty.call(node.attrs, key)) names.push(String(key));
      }
    }
    return names;
  }

  function hasNativeSpvMarker(node) {
    var names = attributeNames(node);
    for (var i = 0; i < names.length; i++) {
      if (
        names[i].indexOf("data-spv-") === 0 &&
        names[i] !== "data-spv-mobile-sidebar" &&
        names[i] !== "data-spv-mobile-card" &&
        names[i] !== "data-spv-mobile-list" &&
        names[i] !== "data-spv-mobile-source" &&
        names[i] !== "data-spv-stage-chip" &&
        names[i] !== "data-spv-search" &&
        names[i] !== "data-spv-cards-markup" &&
        names[i] !== "data-spv-search-markup" &&
        names[i] !== "data-spv-stage-markup" &&
        names[i] !== "data-spv-stage-option" &&
        names[i] !== "data-spv-price" &&
        names[i] !== "data-spv-solo-mode" &&
        names[i] !== "data-spv-solo-active" &&
        names[i] !== "data-spv-solo-badge" &&
        names[i] !== "data-spv-solo-bound" &&
        names[i] !== "data-spv-empty-field" &&
        names[i] !== "data-spv-note-card" &&
        names[i] !== "data-spv-login-btn" &&
        names[i] !== "data-spv-apple-label"
      ) {
        return true;
      }
    }
    if (node && node.getAttribute) {
      var known = [
        "data-spv-tab",
        "data-spv-account",
        "data-spv-account-markup",
        "data-spv-footer",
        "data-spv-hide-web-pill",
        "data-spv-hide-login-chrome",
      ];
      for (var k = 0; k < known.length; k++) {
        if (node.getAttribute(known[k]) != null) return true;
      }
    }
    return false;
  }

  function isNativeChromeNode(node) {
    var current = node;
    while (current && current !== root.document) {
      var id = nodeId(current);
      if (
        id.indexOf("spv-") === 0 ||
        id === "spv-native-bottom-nav" ||
        id === ACCOUNT_PANEL_ID ||
        id === "spv-native-login-footer"
      ) {
        return true;
      }
      if (hasNativeSpvMarker(current)) return true;
      current = current.parentElement || current.parentNode || null;
    }
    return false;
  }

  function restoreNativeChrome() {
    if (!root.document) return;
    var ids = ["spv-native-bottom-nav", ACCOUNT_PANEL_ID, "spv-native-login-footer"];
    for (var i = 0; i < ids.length; i++) {
      var node = root.document.getElementById(ids[i]);
      if (!node) continue;
      if (node.removeAttribute) node.removeAttribute("data-spv-mobile-sidebar");
      if (node.style && node.style.display === "none") node.style.display = "";
    }
    var marked = queryAll("[id^='spv-'], [data-spv-mobile-sidebar='true']");
    for (var m = 0; m < marked.length; m++) {
      if (!isNativeChromeNode(marked[m])) continue;
      if (marked[m].removeAttribute) marked[m].removeAttribute("data-spv-mobile-sidebar");
      if (marked[m].style && marked[m].style.display === "none") marked[m].style.display = "";
    }
  }

  function dismissDesktopSidebar() {
    if (!root.document || !isNarrowViewport()) return { dismissed: false, reason: "wide" };
    var dismissed = false;
    restoreNativeChrome();
    var drawerInput = root.document.getElementById("navigation-drawer-input");
    if (drawerInput && drawerInput.checked && !isNativeChromeNode(drawerInput)) {
      drawerInput.checked = false;
      dismissed = true;
    }
    var candidates = queryAll(
      "button[aria-label], [role='button'][aria-label], button[aria-expanded='true']",
    );
    for (var i = 0; i < candidates.length; i++) {
      if (isNativeChromeNode(candidates[i])) continue;
      var label = String(
        (candidates[i].getAttribute && candidates[i].getAttribute("aria-label")) ||
          candidates[i].textContent ||
          "",
      ).toLowerCase();
      if (/collapse|close navigation|close menu|hide sidebar|navigation einklappen|menü schließen/.test(label)) {
        dismissed = clickNode(candidates[i]) || dismissed;
      }
    }
    var drawers = queryAll(
      "aside, [id*='navigation-drawer'], [data-testid*='navigation-drawer'], [class*='NavigationDrawer'], [class*='navigation-drawer'], nav[aria-label*='Navigation' i], nav[aria-label*='Seitenleiste' i]",
    );
    for (var d = 0; d < drawers.length; d++) {
      if (isNativeChromeNode(drawers[d])) continue;
      drawers[d].setAttribute("data-spv-mobile-sidebar", "true");
      dismissed = true;
    }
    restoreNativeChrome();
    if (dismissed && root.document.documentElement) {
      root.document.documentElement.classList.add("spv-mobile-sidebar-dismissed");
    }
    return { dismissed: dismissed, reason: dismissed ? "dismissed" : "none" };
  }

  function shouldLandInWorkspace(urlLike) {
    var parsed;
    try {
      parsed = urlLike ? new URL(urlLike, AUTH_ORIGIN) : currentUrl();
    } catch (e) {
      return false;
    }
    if (!isWorkspaceHost(parsed.hostname)) return false;
    if (isLoginPath(parsed.pathname) && parsed.pathname !== "/") return false;
    var path = String(parsed.pathname || "/").replace(/\/+$/, "") || "/";
    return path === "/" || path === "/objects" || path === "/home";
  }

  function landInWorkspace(options) {
    var opts = options || {};
    if (!isNarrowViewport() && !opts.force) {
      return { landed: false, reason: "wide" };
    }
    dismissDesktopSidebar();
    if (!shouldLandInWorkspace()) {
      return { landed: false, reason: "skip", path: currentUrl().pathname };
    }
    if (landed && !opts.force) {
      return { landed: false, reason: "already-landed" };
    }
    landed = true;
    var next = currentUrl().origin + LANDING_PATH;
    if (opts.navigate !== false && root.location) {
      try {
        if (typeof root.location.replace === "function") {
          root.location.replace(next);
        } else {
          root.location.href = next;
        }
      } catch (e) {
        root.location.href = next;
      }
    }
    return { landed: true, url: next };
  }

  function findLogoutControl() {
    var nodes = queryAll("a, button, [role='button'], [role='menuitem']");
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.closest && node.closest("#" + ACCOUNT_PANEL_ID)) continue;
      if (isNativeChromeNode(node)) continue;
      var label = (
        ((node.getAttribute && (node.getAttribute("aria-label") || node.getAttribute("title"))) || "") +
        " " +
        (node.innerText || node.textContent || "")
      )
        .trim()
        .toLowerCase();
      if (/sign out|log out|logout|abmelden|ausloggen/.test(label)) return node;
    }
    return null;
  }

  function isVisibleControl(node) {
    if (!node || node.hidden) return false;
    if (node.getAttribute && node.getAttribute("aria-hidden") === "true") return false;
    try {
      if (root.getComputedStyle) {
        var style = root.getComputedStyle(node);
        if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) {
          return false;
        }
      }
    } catch (e) {}
    try {
      if (typeof node.getBoundingClientRect === "function") {
        var rect = node.getBoundingClientRect();
        if (rect && (rect.width === 0 || rect.height === 0)) return false;
      }
    } catch (e2) {}
    if (node.offsetWidth === 0 || node.offsetHeight === 0) return false;
    return true;
  }

  function findVisibleLogoutControl() {
    var node = findLogoutControl();
    return isVisibleControl(node) ? node : null;
  }

  function storageKeys(storage) {
    var keys = [];
    if (!storage) return keys;
    try {
      if (typeof storage.length === "number" && typeof storage.key === "function") {
        for (var i = 0; i < storage.length; i++) {
          var key = storage.key(i);
          if (key) keys.push(String(key));
        }
      }
    } catch (e) {}
    return keys;
  }

  function isAuthOrWorkspaceKey(key) {
    var name = String(key || "");
    if (!name) return false;
    if (
      name === "tokenPair" ||
      name === "tokenPairState" ||
      name === "isCookieAuthActiveState" ||
      name === "spv.lastWorkspaceSubdomain" ||
      name === "currentUserState" ||
      name === "currentWorkspaceState" ||
      name === "currentWorkspaceMemberState" ||
      name === "currentUserWorkspaceState"
    ) {
      return true;
    }
    return /token|auth|session|workspace|login|jwt|cookie|refresh|access/i.test(name);
  }

  function clearStorageKeys(storage, clearAll) {
    if (!storage) return;
    var keys = storageKeys(storage);
    if (!keys.length) {
      keys = [
        "tokenPair",
        "tokenPairState",
        "isCookieAuthActiveState",
        "spv.lastWorkspaceSubdomain",
        "currentUserState",
        "currentWorkspaceState",
        "currentWorkspaceMemberState",
        "currentUserWorkspaceState",
      ];
    }
    for (var i = 0; i < keys.length; i++) {
      if (!clearAll && !isAuthOrWorkspaceKey(keys[i])) continue;
      try {
        if (typeof storage.removeItem === "function") storage.removeItem(keys[i]);
      } catch (e) {}
    }
    if (clearAll) {
      try {
        if (typeof storage.clear === "function") storage.clear();
      } catch (e2) {}
    }
  }

  function clearAuthStorage() {
    try {
      clearStorageKeys(root.localStorage, false);
    } catch (e) {}
    try {
      clearStorageKeys(root.sessionStorage, true);
    } catch (e2) {}
  }

  function cookieNames() {
    var names = [];
    var raw = "";
    try {
      raw = (root.document && root.document.cookie) || "";
    } catch (e) {}
    String(raw)
      .split(";")
      .forEach(function (part) {
        var name = String(part.split("=")[0] || "").trim();
        if (name && names.indexOf(name) === -1) names.push(name);
      });
    var known = [
      "tokenPair",
      "growthos-session",
      "__Host-growthos-session",
      "growthos-impersonator-session",
      "__Host-growthos-impersonator-session",
      "twenty-session",
      "__Host-twenty-session",
      "twenty-impersonator-session",
      "__Host-twenty-impersonator-session",
    ];
    for (var i = 0; i < known.length; i++) {
      if (names.indexOf(known[i]) === -1) names.push(known[i]);
    }
    return names;
  }

  function expireCookie(name, domain) {
    if (!root.document) return;
    var expired = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    try {
      root.document.cookie = expired;
    } catch (e) {}
    if (name.indexOf("__Host-") === 0) {
      try {
        root.document.cookie = expired + "; Secure";
      } catch (e2) {}
      return;
    }
    if (domain) {
      try {
        root.document.cookie = expired + "; domain=" + domain;
      } catch (e3) {}
    }
  }

  function expireAuthCookies() {
    var host = "";
    try {
      host = currentUrl().hostname || "";
    } catch (e) {}
    var domains = ["", host, host ? "." + host : "", AUTH_HOST, "." + AUTH_HOST, AUTH_HOST_SUFFIX];
    var names = cookieNames();
    for (var i = 0; i < names.length; i++) {
      for (var d = 0; d < domains.length; d++) {
        expireCookie(names[i], domains[d]);
      }
    }
  }

  function readRefreshToken() {
    try {
      var raw = root.localStorage && root.localStorage.getItem && root.localStorage.getItem("tokenPairState");
      if (!raw && root.localStorage && root.localStorage.getItem) {
        raw = root.localStorage.getItem("tokenPair");
      }
      if (!raw) return "";
      var parsed = JSON.parse(raw);
      return (
        (parsed && parsed.refreshToken && (parsed.refreshToken.token || parsed.refreshToken)) ||
        ""
      );
    } catch (e) {
      return "";
    }
  }

  function parseStoredJson(raw) {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      try {
        return JSON.parse(decodeURIComponent(raw));
      } catch (e2) {
        return null;
      }
    }
  }

  function readCookieValue(name) {
    try {
      var cookie = String((root.document && root.document.cookie) || "");
      var parts = cookie.split(";");
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i].trim();
        if (part.indexOf(name + "=") === 0) return part.slice(name.length + 1);
      }
    } catch (e) {}
    return "";
  }

  function tokenFromPair(parsed) {
    if (!parsed) return "";
    if (typeof parsed === "string") return parsed;
    var access = parsed.accessToken || parsed.accessOrWorkspaceAgnosticToken || parsed.token;
    if (!access) return "";
    if (typeof access === "string") return access;
    return String(access.token || "");
  }

  function readAccessToken() {
    var sources = [];
    try {
      if (root.localStorage && root.localStorage.getItem) {
        sources.push(root.localStorage.getItem("tokenPair"));
        sources.push(root.localStorage.getItem("tokenPairState"));
      }
    } catch (e) {}
    sources.push(readCookieValue("tokenPair"));
    sources.push(readCookieValue("tokenPairState"));
    for (var i = 0; i < sources.length; i++) {
      var token = tokenFromPair(parseStoredJson(sources[i]) || sources[i]);
      if (token) return token;
    }
    return "";
  }

  function cookieAuthActive() {
    try {
      var raw = root.localStorage && root.localStorage.getItem && root.localStorage.getItem("isCookieAuthActiveState");
      if (raw === "true" || raw === true) return true;
      var parsed = parseStoredJson(raw);
      return parsed === true;
    } catch (e) {
      return false;
    }
  }

  function readWorkspaceMemberId() {
    try {
      var raw = root.localStorage && root.localStorage.getItem && root.localStorage.getItem("currentWorkspaceMemberState");
      var parsed = parseStoredJson(raw);
      if (!parsed) return "";
      if (typeof parsed === "string") return parsed;
      return String(parsed.id || parsed.workspaceMemberId || "");
    } catch (e) {
      return "";
    }
  }

  function crmLocaleValue(locale) {
    return locale === "de" ? "de-DE" : "en";
  }

  function persistCrmLocaleValue(locale) {
    var value = crmLocaleValue(locale);
    try {
      if (root.localStorage && root.localStorage.setItem) {
        root.localStorage.setItem("locale", value);
        root.localStorage.setItem("spv.locale", locale === "de" ? "de" : "en");
      }
    } catch (e) {}
    try {
      var raw = root.localStorage && root.localStorage.getItem && root.localStorage.getItem("currentWorkspaceMemberState");
      var parsed = parseStoredJson(raw);
      if (parsed && typeof parsed === "object") {
        parsed.locale = value;
        root.localStorage.setItem("currentWorkspaceMemberState", JSON.stringify(parsed));
      }
    } catch (e2) {}
    return value;
  }

  function reloadWorkspace() {
    try {
      if (root.location && typeof root.location.reload === "function") {
        root.location.reload();
        return true;
      }
    } catch (e) {}
    return false;
  }

  function syncSignedInWorkspaceLocale(locale) {
    var clean = locale === "de" ? "de" : "en";
    var parsedUrl = currentUrl();
    if (!isWorkspaceHost(parsedUrl.hostname) || isLoginPath(parsedUrl.pathname)) {
      return Promise.resolve({ synced: false, skipped: true, reason: "not-workspace" });
    }
    var workspaceMemberId = readWorkspaceMemberId();
    if (!workspaceMemberId) {
      return Promise.resolve({ synced: false, skipped: true, reason: "missing-member" });
    }
    var accessToken = readAccessToken();
    if (!accessToken && !cookieAuthActive()) {
      return Promise.resolve({ synced: false, skipped: true, reason: "unauthenticated" });
    }
    if (!root.fetch) {
      return Promise.resolve({ synced: false, skipped: true, reason: "no-fetch" });
    }
    var headers = { "Content-Type": "application/json" };
    if (accessToken) headers.Authorization = "Bearer " + accessToken;
    var body = {
      query:
        "mutation UpdateWorkspaceMemberSettings($input: UpdateWorkspaceMemberSettingsInput!) { updateWorkspaceMemberSettings(input: $input) }",
      variables: {
        input: {
          workspaceMemberId: workspaceMemberId,
          update: { locale: crmLocaleValue(clean) },
        },
      },
    };
    var url = (parsedUrl.origin || AUTH_ORIGIN) + "/metadata";
    persistCrmLocaleValue(clean);
    applyWorkspaceUiLocalization(clean);
    return Promise.resolve(
      root.fetch(url, {
        method: "POST",
        credentials: "include",
        headers: headers,
        body: JSON.stringify(body),
      }),
    )
      .then(function (response) {
        if (response && response.ok === false) {
          return { synced: false, clientApplied: true, skipped: false, reason: "http-error" };
        }
        if (response && typeof response.json === "function") {
          return Promise.resolve(response.json())
            .catch(function () {
              return null;
            })
            .then(function (payload) {
              if (payload && Array.isArray(payload.errors) && payload.errors.length > 0) {
                var msg = String((payload.errors[0] && payload.errors[0].message) || "graphql-error");
                return {
                  synced: false,
                  clientApplied: true,
                  skipped: false,
                  reason: "graphql-error",
                  error: msg,
                  locale: crmLocaleValue(clean),
                };
              }
              reloadWorkspace();
              return { synced: true, clientApplied: true, locale: crmLocaleValue(clean), workspaceMemberId: workspaceMemberId };
            });
        }
        reloadWorkspace();
        return { synced: true, clientApplied: true, locale: crmLocaleValue(clean), workspaceMemberId: workspaceMemberId };
      })
      .catch(function () {
        return { synced: false, clientApplied: true, skipped: false, reason: "network" };
      });
  }

  function postSignOut(url, refreshToken) {
    if (!root.fetch) return Promise.resolve(null);
    var body = {
      query: "mutation SignOut($refreshToken: String) { signOut(refreshToken: $refreshToken) }",
      variables: refreshToken ? { refreshToken: refreshToken } : {},
    };
    return Promise.resolve(
      root.fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    ).catch(function () {
      return null;
    });
  }

  function logoutMetadataUrls() {
    var origin = AUTH_ORIGIN;
    try {
      origin = currentUrl().origin || AUTH_ORIGIN;
    } catch (e) {}
    var urls = [];
    var candidates = [origin + "/metadata", APP_ORIGIN + "/metadata", AUTH_ORIGIN + "/metadata"];
    for (var i = 0; i < candidates.length; i++) {
      if (urls.indexOf(candidates[i]) === -1) urls.push(candidates[i]);
    }
    return urls;
  }

  function callLogoutEndpoint(refreshToken) {
    var urls = logoutMetadataUrls();
    var tasks = [];
    for (var i = 0; i < urls.length; i++) {
      tasks.push(postSignOut(urls[i], refreshToken));
    }
    return Promise.all(tasks);
  }

  function plugin(name) {
    var c = cap();
    return c && c.Plugins ? c.Plugins[name] : null;
  }

  function waitForNativeSessionClear(startFn) {
    return new Promise(function (resolve) {
      var settled = false;
      var previous = root.__SPV_NATIVE_SESSION_CLEARED;
      function finish(result) {
        if (settled) return;
        settled = true;
        root.__SPV_NATIVE_SESSION_CLEARED = previous;
        resolve(result);
      }
      root.__SPV_NATIVE_SESSION_CLEARED = function () {
        finish({ ok: true });
      };
      try {
        startFn();
      } catch (e) {
        finish({ ok: false, reason: "native-clear-failed" });
        return;
      }
      try {
        root.setTimeout(function () {
          finish({ ok: true, timedOut: true });
        }, 2500);
      } catch (e2) {
        finish({ ok: true, timedOut: true });
      }
    });
  }

  function clearCapacitorCookies() {
    var cookies = plugin("CapacitorCookies");
    if (cookies && typeof cookies.clearAllCookies === "function") {
      return Promise.resolve(cookies.clearAllCookies()).catch(function () {
        return null;
      });
    }
    try {
      if (root.CapacitorCookies && typeof root.CapacitorCookies.clearAllCookies === "function") {
        return Promise.resolve(root.CapacitorCookies.clearAllCookies()).catch(function () {
          return null;
        });
      }
    } catch (e) {}
    return Promise.resolve(null);
  }

  function clearNativeSession() {
    var tasks = [clearCapacitorCookies()];
    try {
      if (root.GrowthOsSession && typeof root.GrowthOsSession.clearSessionCookies === "function") {
        tasks.push(
          waitForNativeSessionClear(function () {
            try {
              root.GrowthOsSession.clearSessionCookies("");
            } catch (e2) {
              root.GrowthOsSession.clearSessionCookies();
            }
          }),
        );
      } else if (root.GrowthOsSession && typeof root.GrowthOsSession.signOutNative === "function") {
        tasks.push(
          waitForNativeSessionClear(function () {
            root.GrowthOsSession.signOutNative("");
          }),
        );
      }
    } catch (e3) {}
    try {
      var handler =
        root.webkit &&
        root.webkit.messageHandlers &&
        root.webkit.messageHandlers.GrowthOsSession;
      if (handler && typeof handler.postMessage === "function") {
        tasks.push(
          waitForNativeSessionClear(function () {
            handler.postMessage({ action: "clearSessionCookies", callbackId: "sign-out" });
          }),
        );
      }
    } catch (e4) {}
    return Promise.all(tasks).then(function () {
      return { ok: true };
    });
  }

  function markLoggedOutAndClearWorkspace() {
    var tasks = [];
    if (root.SPVAppPreferences && root.SPVAppPreferences.markLoggedOut) {
      tasks.push(Promise.resolve(root.SPVAppPreferences.markLoggedOut()).catch(function () {}));
    } else if (root.SPVAppPreferences && root.SPVAppPreferences.clearWorkspace) {
      tasks.push(Promise.resolve(root.SPVAppPreferences.clearWorkspace()).catch(function () {}));
    }
    return Promise.all(tasks);
  }

  function navigateLoggedOut() {
    if (!root.location) return;
    try {
      if (typeof root.location.replace === "function") {
        root.location.replace(AUTH_ORIGIN);
        return;
      }
    } catch (e) {}
    root.location.href = AUTH_ORIGIN;
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = null;
      try {
        timer = root.setTimeout(function () {
          if (settled) return;
          settled = true;
          resolve(null);
        }, ms);
      } catch (e) {}
      Promise.resolve(promise).then(
        function (value) {
          if (settled) return;
          settled = true;
          if (timer) root.clearTimeout(timer);
          resolve(value);
        },
        function () {
          if (settled) return;
          settled = true;
          if (timer) root.clearTimeout(timer);
          resolve(null);
        },
      );
    });
  }

  function signOut() {
    root.__SPV_SIGNING_OUT = true;
    var refreshToken = readRefreshToken();
    clearAuthStorage();
    expireAuthCookies();
    return markLoggedOutAndClearWorkspace()
      .then(function () {
        return withTimeout(callLogoutEndpoint(refreshToken), 2500);
      })
      .then(function () {
        return withTimeout(clearNativeSession(), 4000);
      })
      .then(function () {
        return markLoggedOutAndClearWorkspace();
      })
      .then(function () {
        clearAuthStorage();
        expireAuthCookies();
        navigateLoggedOut();
        return { ok: true, method: "session-cleared" };
      });
  }

  function openExternal(url) {
    if (root.GrowthOsNative && root.GrowthOsNative.openExternal) {
      return root.GrowthOsNative.openExternal(url);
    }
    var Browser = cap() && cap().Plugins ? cap().Plugins.Browser : null;
    if (Browser && Browser.open) return Browser.open({ url: url });
    if (root.open) root.open(url, "_blank", "noopener,noreferrer");
    return Promise.resolve();
  }

  function setLocale(next) {
    var clean = next === "de" ? "de" : "en";
    var apply = function () {
      if (root.SPVAppPreferences && root.SPVAppPreferences.applyLocale) {
        root.SPVAppPreferences.applyLocale(clean);
      } else if (root.document && root.document.documentElement) {
        root.document.documentElement.lang = clean;
      }
      if (root.SPVAppPreferences && root.SPVAppPreferences.syncCrmLocale) {
        root.SPVAppPreferences.syncCrmLocale(clean);
      }
      renderAccountPanel();
      if (root.SPVBottomNav && root.SPVBottomNav.render) root.SPVBottomNav.render();
      if (root.SPVNative && root.SPVNative.applyNativeLoginFooter) {
        root.SPVNative.applyNativeLoginFooter();
      }
      if (root.SPVNative && root.SPVNative.applyLoginLocaleToggle) {
        root.SPVNative.applyLoginLocaleToggle();
      }
      if (root.SPVNative && root.SPVNative.applyLoginChromeLocalization) {
        root.SPVNative.applyLoginChromeLocalization();
      }
      if (root.SPVNative && root.SPVNative.renderOfflineOverlay) {
        root.SPVNative.renderOfflineOverlay();
      }
      applyMobileWorkspaceChrome();
      return clean;
    };
    if (root.SPVAppPreferences && root.SPVAppPreferences.setLocale) {
      return root.SPVAppPreferences.setLocale(clean).then(apply).then(function (applied) {
        return syncSignedInWorkspaceLocale(clean).then(function () {
          return applied;
        });
      });
    }
    return Promise.resolve(apply()).then(function (applied) {
      return syncSignedInWorkspaceLocale(clean).then(function () {
        return applied;
      });
    });
  }

  function ensureAccountPanel() {
    if (!root.document) return null;
    injectStyle();
    var panel = root.document.getElementById(ACCOUNT_PANEL_ID);
    if (panel) return panel;
    panel = root.document.createElement("section");
    panel.id = ACCOUNT_PANEL_ID;
    panel.hidden = true;
    panel.setAttribute("aria-label", locale() === "de" ? "Konto" : "Account");
    var host = root.document.body || root.document.documentElement;
    if (host.firstChild) host.insertBefore(panel, host.firstChild);
    else host.appendChild(panel);
    panel.addEventListener("click", function (event) {
      var target = event.target && event.target.closest ? event.target.closest("[data-spv-account]") : null;
      if (!target) return;
      var action = target.getAttribute("data-spv-account");
      if (action === "locale-de" || action === "locale-en") {
        event.preventDefault();
        setLocale(action === "locale-de" ? "de" : "en").catch(function () {});
        return;
      }
      if (action === "sign-out") {
        event.preventDefault();
        signOut().catch(function () {});
        return;
      }
      var href = target.getAttribute("href");
      if (href && /^https?:/i.test(href)) {
        event.preventDefault();
        openExternal(href);
      }
    });
    return panel;
  }

  function renderAccountPanel() {
    if (!root.document) return { visible: false };
    var parsed = currentUrl();
    var show =
      (isNative() || root.__SPV_WORKSPACE_ALLOW_NON_NATIVE) &&
      isCrmHost(parsed.hostname) &&
      isProfilePath(parsed.pathname);
    var panel = ensureAccountPanel();
    if (!panel) return { visible: false };
    var labels = copy();
    var lang = locale();
    panel.hidden = !show;
    panel.setAttribute("aria-label", labels.account);
    if (!show) return { visible: false, locale: lang };
    var markup =
      "<h2>" + labels.account + "</h2>" +
      "<div class='spv-account-row' role='group' aria-label='" + labels.language + "'>" +
      "<button type='button' data-spv-account='locale-de' aria-pressed='" + (lang === "de" ? "true" : "false") + "'>🌐 Deutsch</button>" +
      "<button type='button' data-spv-account='locale-en' aria-pressed='" + (lang === "en" ? "true" : "false") + "'>🌐 English</button>" +
      "</div>" +
      "<div class='spv-account-row'>" +
      "<button type='button' class='spv-account-signout' data-spv-account='sign-out'>" + labels.signOut + "</button>" +
      "</div>" +
      "<div class='spv-account-row'>" +
      "<a data-spv-account='privacy' data-external='true' href='" + LEGAL.privacy + "'>" + labels.privacy + "</a>" +
      "<a data-spv-account='terms' data-external='true' href='" + LEGAL.terms + "'>" + labels.terms + "</a>" +
      "<a data-spv-account='support' data-external='true' href='" + LEGAL.support + "'>" + labels.support + "</a>" +
      "<a data-spv-account='delete' data-external='true' href='" + ACCOUNT_DELETION_URL + "'>" + labels.deleteAccount + "</a>" +
      "</div>" +
      renderSoloPlanCard(labels);
    if (panel.getAttribute("data-spv-account-markup") !== markup) {
      panel.setAttribute("data-spv-account-markup", markup);
      panel.innerHTML = markup;
    }
    bindSoloPlanCard(panel);
    return { visible: true, locale: lang, billing: soloPlanState() };
  }

  function normalizeAccountTier(value) {
    var tier = String(value || "")
      .trim()
      .toLowerCase();
    if (tier === "team" || tier === "solo") return tier;
    return "";
  }

  function readJsonStorage(key) {
    try {
      var raw = root.localStorage && root.localStorage.getItem && root.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function workspaceMemberCount(workspace) {
    if (!workspace || typeof workspace !== "object") return 0;
    if (Array.isArray(workspace.workspaceMembers)) return workspace.workspaceMembers.length;
    if (Array.isArray(workspace.members)) return workspace.members.length;
    var counted = Number(
      workspace.workspaceMembersCount || workspace.membersCount || workspace.memberCount || 0,
    );
    return counted > 0 ? counted : 0;
  }

  function billingPlanName(workspace) {
    if (!workspace || typeof workspace !== "object") return "";
    var billing =
      workspace.currentBillingSubscription ||
      workspace.billingSubscription ||
      workspace.billing ||
      {};
    return String(
      billing.plan ||
        billing.planKey ||
        billing.product ||
        billing.nickname ||
        workspace.plan ||
        workspace.planKey ||
        "",
    ).toLowerCase();
  }

  function detectAccountKind() {
    var explicit = normalizeAccountTier(root.SPV_ACCOUNT_TIER || root.__SPV_ACCOUNT_KIND);
    if (explicit) return explicit;
    try {
      var attr =
        root.document &&
        root.document.documentElement &&
        root.document.documentElement.getAttribute &&
        root.document.documentElement.getAttribute("data-spv-account-tier");
      explicit = normalizeAccountTier(attr);
      if (explicit) return explicit;
    } catch (e) {}
    var workspace = readJsonStorage("currentWorkspaceState") || readJsonStorage("currentUserWorkspaceState") || {};
    var plan = billingPlanName(workspace);
    if (/\b(team|growth|scale|enterprise|business)\b/.test(plan)) return "team";
    if (/\bsolo\b/.test(plan)) return "solo";
    if (workspaceMemberCount(workspace) > 1) return "team";
    return "solo";
  }

  function soloPlanState() {
    var billing = root.SPVBillingBridge;
    var status = billing && billing.status ? billing.status() : { ready: false, reason: "unavailable", skus: {} };
    var kind = detectAccountKind();
    var keysReady = !!(status && (status.ready || status.configured || status.reason === "ready" || status.reason === "configured" || status.reason === "plugin-unavailable"));
    if (status && status.reason === "missing-api-key") keysReady = false;
    if (status && status.reason === "unavailable") keysReady = false;
    if (!keysReady) {
      return { visible: false, mode: "hidden", kind: kind, reason: (status && status.reason) || "missing-api-key", skus: (status && status.skus) || {} };
    }
    if (kind === "team") {
      return { visible: true, mode: "managed", kind: kind, clickable: false, skus: status.skus || {} };
    }
    return { visible: true, mode: "solo", kind: kind, clickable: true, skus: status.skus || {} };
  }

  function renderSoloPlanCard(labels) {
    var state = soloPlanState();
    if (!state.visible) return "";
    if (state.mode === "managed") {
      return (
        "<div id='spv-native-solo-card' data-spv-solo-mode='managed'>" +
        "<h3>" + labels.soloPlan + "</h3>" +
        "<p>" + labels.managed + "</p>" +
        "</div>"
      );
    }
    var skus = state.skus || {};
    var billing = root.SPVBillingBridge;
    var livePrices = billing && billing.packagePrices ? billing.packagePrices() : {};
    var monthlyPrice = livePrices.monthly || labels.monthlyPrice;
    var yearlyPrice = livePrices.yearly || labels.yearlyPrice;
    var soloActive = !!(billing && billing.isEntitlementActive && billing.isEntitlementActive("solo"));
    return (
      "<div id='spv-native-solo-card' data-spv-solo-mode='solo' data-spv-solo-active='" + (soloActive ? "true" : "false") + "'>" +
      "<h3>" + labels.soloPlan + "</h3>" +
      (soloActive ? "<div class='spv-solo-badge' data-spv-solo-badge='true'>" + labels.soloActive + "</div>" : "") +
      "<p>" + labels.soloBody + "</p>" +
      "<div class='spv-account-row'>" +
      "<button type='button' data-spv-account='solo-monthly' data-package='$rc_monthly' data-sku='" + (skus.soloMonthly || "") + "' data-spv-price='" + monthlyPrice + "'><span class='spv-solo-period'>" + labels.monthly + "</span> " + monthlyPrice + "</button>" +
      "<button type='button' data-spv-account='solo-yearly' data-package='$rc_annual' data-sku='" + (skus.soloYearly || "") + "' data-spv-price='" + yearlyPrice + "'><span class='spv-solo-period'>" + labels.yearly + "</span> " + yearlyPrice + "</button>" +
      "</div>" +
      "<div class='spv-account-row'>" +
      "<button type='button' data-spv-account='restore-purchases' style='min-width:44px;min-height:44px'>" + labels.restore + "</button>" +
      "</div>" +
      "</div>"
    );
  }

  function bindSoloPlanCard(panel) {
    if (!panel || panel.getAttribute("data-spv-solo-bound") === "true") return;
    panel.setAttribute("data-spv-solo-bound", "true");
    panel.addEventListener("click", function (event) {
      var target = event.target && event.target.closest ? event.target.closest("[data-spv-account]") : null;
      if (!target) return;
      var action = target.getAttribute("data-spv-account");
      var billing = root.SPVBillingBridge;
      if (!billing) return;
      if (action === "solo-monthly" || action === "solo-yearly") {
        event.preventDefault();
        var period = action === "solo-yearly" ? "yearly" : "monthly";
        var sku = target.getAttribute("data-sku") || (action === "solo-yearly" ? billing.skus().soloYearly : billing.skus().soloMonthly);
        var purchase = billing.purchaseSoloPlan
          ? billing.purchaseSoloPlan(period)
          : billing.purchaseSku
            ? billing.purchaseSku(sku)
            : Promise.resolve({ ok: false });
        purchase
          .then(function () {
            return billing.refresh ? billing.refresh() : null;
          })
          .then(function () {
            renderAccountPanel();
          })
          .catch(function () {});
        return;
      }
      if (action === "restore-purchases") {
        event.preventDefault();
        var restore = billing.restorePurchases ? billing.restorePurchases() : Promise.resolve({ ok: false });
        restore
          .then(function () {
            return billing.refresh ? billing.refresh() : null;
          })
          .then(function () {
            renderAccountPanel();
          })
          .catch(function () {});
      }
    });
  }

  function isSignedInWorkspace() {
    var parsed = currentUrl();
    return isWorkspaceHost(parsed.hostname) && !isLoginPath(parsed.pathname);
  }

  function isNarrowMobile() {
    try {
      if (isNative()) return true;
      var width =
        (root.innerWidth || 0) ||
        (root.document && root.document.documentElement && root.document.documentElement.clientWidth) ||
        0;
      return width > 0 && width <= 1400;
    } catch (e) {
      return true;
    }
  }

  function isRecordListPath(pathname) {
    var path = String(pathname || "").toLowerCase();
    return /\/objects\/(opportunities|people|tasks|companies)/.test(path);
  }

  function isRecordDetailPath(pathname) {
    var path = String(pathname || "").toLowerCase();
    return /\/object\/(opportunity|person|company|task)\//.test(path) ||
      /\/objects\/(opportunities|people|companies)\/[^/]+/.test(path);
  }

  function isTasksPath(pathname) {
    return /\/objects\/tasks|\/object\/task\//.test(String(pathname || "").toLowerCase());
  }

  function untitledTaskLabel() {
    return copy().untitledTask;
  }

  var WORKSPACE_UI_COPY = [
    { en: "Opportunities", de: "Deals" },
    { en: "All Opportunities", de: "Alle Deals" },
    { en: "Companies", de: "Firmen" },
    { en: "All Companies", de: "Alle Firmen" },
    { en: "People", de: "Kontakte" },
    { en: "All People", de: "Alle Kontakte" },
    { en: "Tasks", de: "Aufgaben" },
    { en: "All Tasks", de: "Alle Aufgaben" },
    { en: "Notes", de: "Notizen" },
    { en: "Add New", de: "Neu anlegen" },
    { en: "Add note", de: "Notiz hinzufügen" },
    { en: "New note", de: "Neue Notiz" },
    { en: "Filter", de: "Filtern" },
    { en: "Sort", de: "Sortieren" },
    { en: "Options", de: "Optionen" },
    { en: "Close date", de: "Abschlussdatum" },
    { en: "Amount", de: "Betrag" },
    { en: "Stage", de: "Phase" },
    { en: "Point of Contact", de: "Ansprechpartner" },
    { en: "Company", de: "Firma" },
    { en: "Owner", de: "Verantwortlich" },
    { en: "Phones", de: "Telefon" },
    { en: "Emails", de: "E-Mails" },
    { en: "Due Date", de: "Fälligkeitsdatum" },
    { en: "Due date", de: "Fälligkeitsdatum" },
    { en: "Status", de: "Status" },
    { en: "Assignee", de: "Zuständig" },
    { en: "Created at", de: "Erstellt am" },
    { en: "Timeline", de: "Verlauf" },
    { en: "Files", de: "Dateien" },
    { en: "Calendar", de: "Kalender" },
    { en: "Settings", de: "Einstellungen" },
    { en: "Profile", de: "Profil" },
    { en: "Page not found", de: "Seite nicht gefunden" },
  ];

  function applyWorkspaceUiLocalization(lang) {
    if (!root.document || !isSignedInWorkspace()) return { updated: 0 };
    var target = lang === "de" || lang === "en" ? lang : locale();
    var updated = 0;
    var nodes = queryAll("h1, h2, h3, button, [role='tab'], [role='columnheader'], label, span");
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!node || isNativeChromeNode(node)) continue;
      if (node.children && node.children.length > 0) continue;
      var raw = String(node.textContent || "").replace(/\s+/g, " ").trim();
      if (!raw || raw.length > 48) continue;
      for (var c = 0; c < WORKSPACE_UI_COPY.length; c++) {
        var pair = WORKSPACE_UI_COPY[c];
        if (raw === pair.en || raw === pair.de) {
          var next = target === "de" ? pair.de : pair.en;
          if (raw !== next) {
            node.textContent = next;
            updated += 1;
          }
          break;
        }
      }
    }
    return { updated: updated, locale: target };
  }

  function isUntitledPlaceholder(text) {
    var clean = String(text || "").trim().toLowerCase();
    return !clean || clean === "untitled" || clean === "untitled task" || clean === "unbenannte aufgabe";
  }

  function meaningfulTaskTitle(extraTexts, index) {
    var prefix = locale() === "de" ? "Aufgabe" : "Task";
    if (extraTexts && extraTexts.length) {
      for (var i = 0; i < extraTexts.length; i++) {
        var candidate = String(extraTexts[i] || "").trim();
        if (!candidate || isUntitledPlaceholder(candidate)) continue;
        if (candidate.length <= 42) {
          return prefix + " · " + candidate;
        }
      }
    }
    if (typeof index === "number" && index >= 0) {
      return prefix + " #" + String(index + 1);
    }
    return untitledTaskLabel();
  }

  function applyUntitledTaskFallback() {
    if (!root.document || !isTasksPath(currentUrl().pathname)) return { updated: 0 };
    var updated = 0;
    var nodes = queryAll("a, span, div, p, td, [role='cell'], [role='gridcell'], [data-spv-mobile-card='true']");
    var idx = 0;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (isNativeChromeNode(node)) continue;
      var text = String(node.textContent || "").trim();
      if (isUntitledPlaceholder(text) && text.length > 0) {
        if (node.children && node.children.length) continue;
        var label = meaningfulTaskTitle([], idx);
        idx += 1;
        if (node.textContent !== label) {
          node.textContent = label;
          updated += 1;
        }
      }
    }
    return { updated: updated, label: untitledTaskLabel() };
  }

  var EMPTY_FIELD_CANONICAL = {
    "close date": "close_date",
    "abschlussdatum": "close_date",
    "owner": "owner",
    "verantwortlich": "owner",
    "phones": "phones",
    "telefon": "phones",
    "linkedin": "linkedin",
    "emails": "emails",
    "email": "emails",
    "e-mail": "emails",
    "city": "city",
    "stadt": "city",
    "address": "address",
    "adresse": "address",
    "domain": "domain",
    "job title": "job_title",
    "position": "job_title",
    "point of contact": "poc",
    "ansprechpartner": "poc",
    "company": "company",
    "firma": "company",
    "employees": "employees",
    "mitarbeiter": "employees",
    "arr": "arr",
    "due date": "due_date",
    "fälligkeitsdatum": "due_date",
    "assignee": "assignee",
    "zuständig": "assignee",
    "website": "website",
    "x": "x",
    "twitter": "x",
    "amount": "amount",
    "betrag": "amount",
    "created by": "created_by",
    "erstellt von": "created_by",
    "relations": "relations",
    "verknüpfungen": "relations",
    "description": "description",
    "beschreibung": "description",
    "tags": "tags",
    "domain name": "domain",
    "account owner": "owner",
    "annual recurring revenue": "arr",
    "ideal customer profile": "icp",
    "body": "body",
    "created at": "created_at",
    "erstellt am": "created_at",
    "creation date": "created_at",
    "erstellungsdatum": "created_at",
  };

  var EMPTY_FIELD_LABELS = {
    "close date": true,
    "abschlussdatum": true,
    "owner": true,
    "verantwortlich": true,
    "phones": true,
    "telefon": true,
    "linkedin": true,
    "emails": true,
    "email": true,
    "e-mail": true,
    "city": true,
    "stadt": true,
    "address": true,
    "adresse": true,
    "domain": true,
    "job title": true,
    "position": true,
    "point of contact": true,
    "ansprechpartner": true,
    "company": true,
    "firma": true,
    "employees": true,
    "mitarbeiter": true,
    "arr": true,
    "due date": true,
    "fälligkeitsdatum": true,
    "assignee": true,
    "zuständig": true,
    "website": true,
    "x": true,
    "twitter": true,
    "amount": true,
    "betrag": true,
    "created by": true,
    "erstellt von": true,
    "relations": true,
    "verknüpfungen": true,
    "description": true,
    "beschreibung": true,
    "tags": true,
    "domain name": true,
    "account owner": true,
    "annual recurring revenue": true,
    "ideal customer profile": true,
    "body": true,
    "created at": true,
    "erstellt am": true,
    "creation date": true,
    "erstellungsdatum": true,
  };

  function emptyFieldLabel() {
    return copy().notSet || (locale() === "de" ? "Nicht gesetzt" : "Not set");
  }

  function applyEmptyFieldCleanup() {
    if (!root.document || !isRecordDetailPath(currentUrl().pathname)) return { cleaned: 0 };
    var cleaned = 0;
    var labelText = emptyFieldLabel();
    var nodes = queryAll("span, div, p");
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!node || isNativeChromeNode(node)) continue;
      if (node.children && node.children.length > 0) continue;
      var alreadyMarked = node.getAttribute && node.getAttribute("data-spv-empty-field") === "true";
      var raw = String(node.textContent || "").replace(/\s+/g, " ").trim();
      if (alreadyMarked) {
        if ((raw === "—" || raw === "Nicht gesetzt" || raw === "Not set") && raw !== labelText) {
          node.textContent = labelText;
          cleaned += 1;
        }
        continue;
      }
      var lower = raw.toLowerCase();
      if (!raw || !EMPTY_FIELD_LABELS[lower]) continue;
      if (node.closest && node.closest("[class*='Timeline'], [data-testid*='timeline']")) continue;
      var row = node.parentElement;
      var hops = 0;
      var matchedLabelSibling = false;
      while (row && hops < 7 && row !== root.document.body) {
        var rowTestId = row.getAttribute ? String(row.getAttribute("data-testid") || "") : "";
        if (rowTestId === "record-fields-widget") break;
        var rowTextLen = String(row.textContent || "").length;
        if (hops >= 4 && rowTextLen > 240) break;
        var leaves = [];
        try {
          if (row.querySelectorAll) leaves = Array.prototype.slice.call(row.querySelectorAll("span, div, label, p"));
        } catch (e) {}
        var occurrences = [];
        var canon = EMPTY_FIELD_CANONICAL[lower] || lower;
        for (var l = 0; l < leaves.length; l++) {
          if (leaves[l].children && leaves[l].children.length > 0) continue;
          var leafLower = String(leaves[l].textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
          if (
            leafLower === lower ||
            (EMPTY_FIELD_CANONICAL[leafLower] && EMPTY_FIELD_CANONICAL[leafLower] === canon)
          ) {
            occurrences.push(leaves[l]);
          }
        }
        if (occurrences.length >= 2 && occurrences[occurrences.length - 1] === node) {
          matchedLabelSibling = true;
          break;
        }
        row = row.parentElement;
        hops += 1;
      }
      if (matchedLabelSibling) {
        node.textContent = labelText;
        if (node.setAttribute) node.setAttribute("data-spv-empty-field", "true");
        cleaned += 1;
      }
    }
    return { cleaned: cleaned };
  }

  function cleanNotFoundDemoData() {
    if (!root.document || !root.document.body) return { removed: 0 };
    var bodyText = String(root.document.body.textContent || "");
    var hasDemo =
      bodyText.indexOf("Tim Apple") !== -1 ||
      bodyText.indexOf("Phil Schiller") !== -1 ||
      bodyText.indexOf("Jony Ive") !== -1;
    if (!hasDemo) return { removed: 0 };
    var isNotFound =
      /seite nicht gefunden|page not found|404/i.test(bodyText) ||
      !isRecordListPath(currentUrl().pathname);
    if (!isNotFound) return { removed: 0 };
    var removed = 0;
    var candidates = queryAll("div, section, main, aside, table, ul");
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (!el || !el.parentNode || isNativeChromeNode(el)) continue;
      if (el.id === "root" || el === root.document.body || el === root.document.documentElement) continue;
      var txt = String(el.textContent || "");
      if (
        (txt.indexOf("Tim Apple") !== -1 || txt.indexOf("Phil Schiller") !== -1 || txt.indexOf("Jony Ive") !== -1) &&
        !/seite nicht gefunden|page not found|zurück|back to|not found/i.test(txt)
      ) {
        el.parentNode.removeChild(el);
        removed += 1;
      }
    }
    return { removed: removed };
  }

  function enhanceNoteCards() {
    if (!root.document || !isRecordDetailPath(currentUrl().pathname)) return { enhanced: 0 };
    var enhanced = 0;
    var cards = queryAll("[class*='NoteCard'], [class*='note-card'], [data-testid*='note-card'], [class*='ActivityCard']");
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      if (!card || isNativeChromeNode(card)) continue;
      if (card.setAttribute) card.setAttribute("data-spv-note-card", "true");
      enhanced += 1;
    }
    return { enhanced: enhanced };
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function nodeText(node) {
    return String((node && (node.innerText || node.textContent)) || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function nodeClassName(node) {
    if (!node) return "";
    if (typeof node.className === "string") return node.className;
    if (node.getAttribute) return String(node.getAttribute("class") || "");
    return "";
  }

  function hasClassToken(node, token) {
    return (" " + nodeClassName(node) + " ").indexOf(" " + token + " ") !== -1;
  }

  function recordIdFromNode(node) {
    if (!node || !node.getAttribute) return "";
    var selectable = String(node.getAttribute("data-selectable-id") || "").trim();
    if (selectable) return selectable;
    var testId = String(node.getAttribute("data-testid") || "");
    if (/^row-id-/i.test(testId)) return testId.replace(/^row-id-/i, "");
    var tableRecordId = String(node.getAttribute("data-record-table-record-id") || "").trim();
    return tableRecordId;
  }

  function objectSegmentForKind(kind) {
    if (kind === "deals") return "opportunity";
    if (kind === "companies") return "company";
    if (kind === "contacts") return "person";
    if (kind === "tasks") return "task";
    return "";
  }

  function hrefMatchesKind(href, kind) {
    var seg = objectSegmentForKind(kind);
    if (!seg) return /\/object\/(opportunity|person|task|company)\//i.test(String(href || ""));
    return String(href || "").toLowerCase().indexOf("/object/" + seg + "/") !== -1;
  }

  function constructedRecordHref(recordId) {
    if (!recordId) return "";
    var seg = objectSegmentForKind(currentListKind());
    if (!seg) return "";
    return "/object/" + seg + "/" + recordId;
  }

  function recordHrefFromNode(node) {
    if (!node) return "";
    var kind = currentListKind();
    var href = "";
    if (node.tagName === "A" || (node.getAttribute && node.getAttribute("href"))) {
      href = node.href || (node.getAttribute && node.getAttribute("href")) || "";
      if (hrefMatchesKind(href, kind)) return href;
      if (kind && /\/object\/(opportunity|person|task|company)\//i.test(href)) return "";
    }
    var links = [];
    try {
      if (node.querySelectorAll) links = Array.prototype.slice.call(node.querySelectorAll("a[href]"));
    } catch (e) {}
    if (!links.length && node.children) {
      var walk = function (current) {
        var kids = current.children || [];
        for (var i = 0; i < kids.length; i++) {
          if (kids[i].tagName === "A") links.push(kids[i]);
          walk(kids[i]);
        }
      };
      walk(node);
    }
    for (var l = 0; l < links.length; l++) {
      href = links[l].href || (links[l].getAttribute && links[l].getAttribute("href")) || "";
      if (hrefMatchesKind(href, kind)) return href;
    }
    var recordId = recordIdFromNode(node);
    if (!recordId) {
      try {
        var nested =
          node.querySelector &&
          (node.querySelector("[data-selectable-id]") || node.querySelector("[data-testid^='row-id-']"));
        recordId = recordIdFromNode(nested);
      } catch (e2) {}
    }
    var constructed = constructedRecordHref(recordId);
    if (constructed) return constructed;
    if (!kind) {
      for (var l2 = 0; l2 < links.length; l2++) {
        href = links[l2].href || (links[l2].getAttribute && links[l2].getAttribute("href")) || "";
        if (/\/object\/(opportunity|person|task|company)\//i.test(href)) return href;
      }
    }
    return "";
  }

  function looksLikeHeaderRow(node) {
    if (!node) return true;
    if (node.tagName === "THEAD" || node.tagName === "TH") return true;
    if (node.getAttribute && node.getAttribute("data-table-header") != null) return true;
    if (hasClassToken(node, "header-cell")) return true;
    var testId = (node.getAttribute && node.getAttribute("data-testid")) || "";
    if (/header|column-header/i.test(testId)) return true;
    var cells = [];
    try {
      if (node.querySelectorAll) {
        cells = Array.prototype.slice.call(node.querySelectorAll("div.table-cell, td, [role='cell'], [role='gridcell'], .rdg-cell"));
      }
    } catch (e) {}
    if (!cells.length && node.children) cells = Array.prototype.slice.call(node.children);
    if (!cells.length) return false;
    var headerish = 0;
    for (var i = 0; i < cells.length; i++) {
      if (cells[i].tagName === "TH" || hasClassToken(cells[i], "header-cell")) headerish += 1;
    }
    return headerish > 0 && headerish === cells.length;
  }

  function isSourceRecordNode(node) {
    if (!node || node === root.document.body || node === root.document.documentElement) return false;
    if (isNativeChromeNode(node)) return false;
    if (looksLikeHeaderRow(node)) return false;
    var testId = (node.getAttribute && node.getAttribute("data-testid")) || "";
    if (node.tagName === "TR") return true;
    if (hasClassToken(node, "table-row") || hasClassToken(node, "rdg-row") || hasClassToken(node, "record-board-card")) return true;
    if (node.getAttribute && node.getAttribute("data-table-row") != null) return true;
    if (node.getAttribute && node.getAttribute("data-click-outside-id") === "record-board-card") return true;
    if (/^row-id-/i.test(testId) || /record-card/i.test(testId)) return true;
    if (node.id && String(node.id).indexOf("record-board-card-") === 0) return true;
    if (node.getAttribute && node.getAttribute("role") === "row") return true;
    if (recordHrefFromNode(node) && (hasClassToken(node, "table-cell") || node.tagName === "DIV" || node.tagName === "ARTICLE")) {
      return true;
    }
    return false;
  }

  function cellTexts(node) {
    var texts = [];
    var seenTexts = {};
    var cells = [];
    try {
      if (node.querySelectorAll) {
        cells = Array.prototype.slice.call(
          node.querySelectorAll(
            "div.table-cell, td, [role='cell'], [role='gridcell'], .rdg-cell, [data-record-table-col], .record-table-cell-display",
          ),
        );
      }
    } catch (e) {}
    if (!cells.length && node.children) cells = Array.prototype.slice.call(node.children);
    for (var i = 0; i < cells.length; i++) {
      if (isNativeChromeNode(cells[i])) continue;
      var text = nodeText(cells[i]);
      if (!text) continue;
      var norm = text.toLowerCase();
      if (seenTexts[norm]) continue;
      seenTexts[norm] = true;
      texts.push(text);
    }
    if (!texts.length) {
      var whole = nodeText(node);
      if (whole) texts.push(whole);
    }
    return texts;
  }

  function looksLikeAmount(text) {
    return /(?:€|\$|EUR|USD)\s?\d|\d[\d.,\s]*[kKmM]?\s?(?:€|\$|EUR)/i.test(text);
  }

  function looksLikeStage(text) {
    return /^(new|incoming|screening|qualification|meeting|proposal|negotiation|customer|won|lost|closed won|closed lost|neu|eingehend|qualifizierung|angebot|verhandlung|kunde|verloren|gewonnen|todo|to do|in progress|done|offen|in arbeit|erledigt)$/i.test(
      String(text || "").trim(),
    );
  }

  function currentListKind() {
    var path = String(currentUrl().pathname || "").toLowerCase();
    if (path.indexOf("/objects/opportunities") === 0 || path.indexOf("/object/opportunity/") === 0) return "deals";
    if (path.indexOf("/objects/companies") === 0 || path.indexOf("/object/company/") === 0) return "companies";
    if (path.indexOf("/objects/people") === 0 || path.indexOf("/object/person/") === 0) return "contacts";
    if (path.indexOf("/objects/tasks") === 0 || path.indexOf("/object/task/") === 0) return "tasks";
    return "";
  }

  function collectMobileRecords() {
    var records = [];
    var seen = {};
    if (!root.document) return records;
    var kind = currentListKind();
    var seg = objectSegmentForKind(kind);
    var selectors = [
      "[data-testid^='row-id-']",
      "[data-table-row]",
      "div.table-row",
      ".table-row",
      "tr",
      ".rdg-row",
      "[role='row']",
      "[data-testid*='record-card']",
      ".record-board-card",
      "[data-click-outside-id='record-board-card']",
      "[id^='record-board-card-']",
      "[class*='RecordBoardCard']",
      "[class*='BoardCard']",
    ];
    var nodes = [];
    for (var s = 0; s < selectors.length; s++) {
      var found = queryAll(selectors[s]);
      for (var f = 0; f < found.length; f++) nodes.push(found[f]);
    }
    var linkSelector = seg
      ? "a[href*='/object/" + seg + "/']"
      : "a[href*='/object/opportunity/'], a[href*='/object/company/'], a[href*='/object/person/'], a[href*='/object/task/']";
    var links = queryAll(linkSelector);
    for (var k = 0; k < links.length; k++) {
      var host = links[k];
      var parent = host.parentElement || host.parentNode;
      var hops = 0;
      while (parent && hops < 6) {
        if (isSourceRecordNode(parent) && hrefMatchesKind(recordHrefFromNode(parent), kind)) {
          nodes.push(parent);
          break;
        }
        parent = parent.parentElement || parent.parentNode;
        hops += 1;
      }
      nodes.push(host);
    }
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!isSourceRecordNode(node) && !(node.tagName === "A" && recordHrefFromNode(node))) continue;
      var href = recordHrefFromNode(node);
      if (kind && href && !hrefMatchesKind(href, kind)) continue;
      var texts = cellTexts(node);
      var cleanAvatarText = function (val) {
        var s = String(val || "").trim().replace(/^-\s*/, "");
        if (s.length > 2 && /^[A-ZÄÖÜ]$/.test(s.charAt(0)) && s.charAt(0) === s.charAt(1) && /[a-zäöüß]/.test(s.charAt(2))) {
          return s.slice(1);
        }
        return s;
      };
      var title = cleanAvatarText(texts[0] || nodeText(node));
      if (kind === "tasks" && isUntitledPlaceholder(title)) {
        title = meaningfulTaskTitle(texts.slice(1), records.length);
      }
      if (!title) continue;
      var key = href || title + "::" + texts.join("|");
      if (seen[key]) continue;
      seen[key] = true;
      var amount = "";
      var stage = "";
      var subtitle = "";
      for (var t = 1; t < texts.length; t++) {
        var cell = texts[t];
        if (!cell || cell.toLowerCase() === title.toLowerCase()) continue;
        if (kind === "tasks" && isUntitledPlaceholder(cell)) continue;
        if (looksLikeAmount(cell)) {
          if (!amount) amount = cell;
        } else if (looksLikeStage(cell)) {
          if (!stage) stage = cell;
        } else if (!subtitle && cell.toLowerCase() !== amount.toLowerCase()) {
          subtitle = cleanAvatarText(cell);
        }
      }
      records.push({
        title: title,
        subtitle: subtitle,
        amount: amount,
        stage: stage,
        href: href,
        source: node,
        kind: kind,
      });
    }
    return records;
  }

  function isDocumentRootNode(node) {
    if (!node) return true;
    if (node === root.document || node === root.document.body || node === root.document.documentElement) return true;
    if (node.id === "root" || node.tagName === "MAIN") return true;
    return false;
  }

  function findListContainerForSource(sourceNode) {
    if (!sourceNode) return null;
    var cur = sourceNode.parentElement || sourceNode.parentNode;
    var best = null;
    var hops = 0;
    while (cur && hops < 8 && !isDocumentRootNode(cur)) {
      var cls = nodeClassName(cur);
      var role = (cur.getAttribute && cur.getAttribute("role")) || "";
      if (
        cur.tagName === "TABLE" ||
        role === "table" ||
        role === "grid" ||
        hasClassToken(cur, "rdg") ||
        /RecordTable|record-table|RecordBoard|record-board/i.test(cls)
      ) {
        best = cur;
      }
      if (!best) best = cur;
      cur = cur.parentElement || cur.parentNode;
      hops += 1;
    }
    return best;
  }

  function markMobileSources(records) {
    var marked = 0;
    for (var i = 0; i < records.length; i++) {
      var node = records[i].source;
      if (!node || !node.setAttribute) continue;
      node.setAttribute("data-spv-mobile-card", "true");
      node.setAttribute("data-spv-mobile-source", "true");
      marked += 1;
      var container = findListContainerForSource(node);
      if (container && container.setAttribute && !isNativeChromeNode(container) && !isDocumentRootNode(container)) {
        container.setAttribute("data-spv-mobile-list", "true");
        container.setAttribute("data-spv-mobile-source", "true");
      } else {
        var parent = node.parentElement || node.parentNode;
        if (parent && parent.setAttribute && !isNativeChromeNode(parent) && !isDocumentRootNode(parent)) {
          parent.setAttribute("data-spv-mobile-list", "true");
          parent.setAttribute("data-spv-mobile-source", "true");
        }
      }
    }
    return marked;
  }

  function ensureMobileCardsHost(records) {
    if (!root.document) return null;
    var host = root.document.getElementById("spv-native-mobile-cards");
    if (!host) {
      host = root.document.createElement("section");
      host.id = "spv-native-mobile-cards";
      host.setAttribute("aria-live", "polite");
      host.addEventListener("click", function (event) {
        var stageChip =
          event.target && event.target.closest ? event.target.closest("[data-spv-stage-chip]") : null;
        if (stageChip) {
          event.preventDefault();
          event.stopPropagation();
          openStagePicker({
            href: stageChip.getAttribute("data-href") || "",
            stage: stageChip.getAttribute("data-stage") || nodeText(stageChip),
            sourceIndex: Number(stageChip.getAttribute("data-source-index") || "-1"),
          });
          return;
        }
        var card = event.target && event.target.closest ? event.target.closest("[data-spv-mobile-card]") : null;
        if (!card) return;
        var href = card.getAttribute("data-href") || "";
        if (href && root.location) {
          event.preventDefault();
          root.location.href = href;
        }
      });
    }
    var targetContainer = null;
    if (records && records.length && records[0].source) {
      targetContainer = findListContainerForSource(records[0].source);
    }
    if (targetContainer && targetContainer.parentNode && targetContainer.parentNode !== host) {
      if (host.parentNode !== targetContainer.parentNode || host.nextSibling !== targetContainer) {
        targetContainer.parentNode.insertBefore(host, targetContainer);
      }
    } else if (!host.parentNode) {
      var fallbackMount =
        (root.document.querySelector && (root.document.querySelector("main") || root.document.getElementById("root"))) ||
        root.document.body ||
        root.document.documentElement;
      if (fallbackMount) fallbackMount.appendChild(host);
    }
    return host;
  }

  function renderMobileRecordCards(records) {
    var host = ensureMobileCardsHost(records);
    if (!host) return { rendered: 0 };
    var show =
      isSignedInWorkspace() &&
      isNarrowMobile() &&
      /\/objects\/(opportunities|companies|people|tasks)/.test(String(currentUrl().pathname || "").toLowerCase()) &&
      records.length > 0;
    host.hidden = !show;
    if (!show) {
      if (root.document.documentElement && root.document.documentElement.classList) {
        root.document.documentElement.classList.remove("spv-mobile-cards-active");
      }
      return { rendered: 0 };
    }
    var markup = "";
    for (var i = 0; i < records.length; i++) {
      var record = records[i];
      var searchBlob = [record.title, record.subtitle, record.amount, record.stage].join(" ").toLowerCase();
      markup +=
        "<button type='button' class='spv-mobile-card' data-spv-mobile-card='true' data-href='" +
        escapeHtml(record.href) +
        "' data-search='" +
        escapeHtml(searchBlob) +
        "'>" +
        "<span class='spv-mobile-card-title'>" +
        escapeHtml(record.title) +
        "</span>" +
        (record.subtitle
          ? "<span class='spv-mobile-card-subtitle'>" + escapeHtml(record.subtitle) + "</span>"
          : "") +
        "<div class='spv-mobile-card-meta'>" +
        (record.amount
          ? "<span class='spv-mobile-card-amount'>" + escapeHtml(record.amount) + "</span>"
          : "") +
        (record.stage
          ? "<span class='spv-mobile-stage-chip' data-spv-stage-chip='true' data-stage='" +
            escapeHtml(record.stage) +
            "' data-href='" +
            escapeHtml(record.href) +
            "' data-source-index='" +
            i +
            "' role='button' tabindex='0'>" +
            escapeHtml(record.stage) +
            "</span>"
          : "") +
        "</div></button>";
    }
    if (host.getAttribute("data-spv-cards-markup") !== markup) {
      host.setAttribute("data-spv-cards-markup", markup);
      host.innerHTML = markup;
    }
    if (root.document.documentElement && root.document.documentElement.classList) {
      root.document.documentElement.classList.add("spv-mobile-cards-active");
    }
    filterMobileCards(currentMobileSearchQuery());
    return { rendered: records.length };
  }

  function applyMobileRecordCards() {
    if (!root.document || !isNarrowMobile() || !isSignedInWorkspace()) {
      renderMobileRecordCards([]);
      return { marked: 0, records: 0 };
    }
    var records = collectMobileRecords();
    var marked = markMobileSources(records);
    if (!marked) {
      var selectors = ["tr", "[role='row']", ".rdg-row", "div.table-row", "[data-testid*='row-id']"];
      for (var s = 0; s < selectors.length; s++) {
        var nodes = queryAll(selectors[s]);
        for (var i = 0; i < nodes.length; i++) {
          var node = nodes[i];
          if (!isSourceRecordNode(node) && node.tagName !== "TR" && !hasClassToken(node, "rdg-row")) continue;
          if (node.setAttribute) node.setAttribute("data-spv-mobile-card", "true");
          marked += 1;
        }
      }
    }
    renderMobileRecordCards(records);
    return { marked: marked, records: records.length };
  }

  function dispatchSearchHotkey() {
    try {
      var eventInit = { key: "k", code: "KeyK", bubbles: true, cancelable: true, metaKey: true, ctrlKey: true };
      var event = root.KeyboardEvent ? new root.KeyboardEvent("keydown", eventInit) : null;
      if (event && root.document) root.document.dispatchEvent(event);
      if (event && root.dispatchEvent) root.dispatchEvent(event);
      return true;
    } catch (e) {
      return false;
    }
  }

  function openQuickSearch() {
    var candidates = queryAll(
      "[data-testid='command-menu'], [data-testid*='search' i], button[aria-label*='Search' i], button[aria-label*='Suche' i], [aria-label*='Command' i]",
    );
    for (var i = 0; i < candidates.length; i++) {
      if (isNativeChromeNode(candidates[i])) continue;
      if (clickNode(candidates[i])) return { opened: true, method: "click" };
    }
    return { opened: dispatchSearchHotkey(), method: "hotkey" };
  }

  var mobileSearchQuery = "";
  var mobileSearchOpen = false;
  var stagePickerState = { href: "", stage: "", sourceIndex: -1 };

  function currentMobileSearchQuery() {
    return mobileSearchQuery;
  }

  function filterMobileCards(query) {
    mobileSearchQuery = String(query || "");
    var needle = mobileSearchQuery.trim().toLowerCase();
    var visible = 0;
    var cards = queryAll("#spv-native-mobile-cards [data-spv-mobile-card='true'], #spv-native-mobile-cards .spv-mobile-card");
    if (!cards.length) {
      cards = queryAll("[data-spv-mobile-card='true']");
    }
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      if (isNativeChromeNode(card) && nodeId(card).indexOf("spv-native-mobile-cards") !== 0 && !(card.getAttribute && card.closest && card.closest("#spv-native-mobile-cards"))) {
        if (!(card.closest && card.closest("#spv-native-mobile-cards"))) continue;
      }
      var hay = String(
        (card.getAttribute && (card.getAttribute("data-search") || "")) + " " + nodeText(card),
      ).toLowerCase();
      var match = !needle || hay.indexOf(needle) !== -1;
      card.hidden = !match;
      if (card.style) card.style.display = match ? "" : "none";
      if (match) visible += 1;
    }
    return { query: mobileSearchQuery, visible: visible };
  }

  function ensureMobileSearchBar() {
    if (!root.document) return null;
    var bar = root.document.getElementById("spv-native-mobile-search-bar");
    var show = isSignedInWorkspace() && isNarrowMobile() && mobileSearchOpen;
    if (!bar) {
      bar = root.document.createElement("div");
      bar.id = "spv-native-mobile-search-bar";
      bar.setAttribute("role", "search");
      root.document.documentElement.appendChild(bar);
      bar.addEventListener("click", function (event) {
        var target = event.target && event.target.closest ? event.target.closest("[data-spv-search]") : event.target;
        if (!target || !target.getAttribute) return;
        var action = target.getAttribute("data-spv-search");
        if (action === "close") {
          event.preventDefault();
          closeMobileSearch();
        }
        if (action === "all") {
          event.preventDefault();
          openQuickSearch();
        }
      });
      bar.addEventListener("input", function (event) {
        var input = event.target;
        if (!input || String(input.type || "").toLowerCase() !== "search") return;
        filterMobileCards(input.value || "");
      });
    }
    var labels = copy();
    var markup =
      "<input type='search' id='spv-native-mobile-search-input' enterkeyhint='search' placeholder='" +
      escapeHtml(labels.searchPlaceholder) +
      "' aria-label='" +
      escapeHtml(labels.search) +
      "' />" +
      "<button type='button' data-spv-search='all'>" +
      escapeHtml(labels.searchAll) +
      "</button>" +
      "<button type='button' data-spv-search='close' aria-label='" +
      escapeHtml(labels.searchClose) +
      "'>" +
      escapeHtml(labels.searchClose) +
      "</button>";
    if (bar.getAttribute("data-spv-search-markup") !== markup) {
      bar.setAttribute("data-spv-search-markup", markup);
      bar.innerHTML = markup;
    }
    bar.hidden = !show;
    var input = bar.querySelector ? bar.querySelector("input[type='search']") : root.document.getElementById("spv-native-mobile-search-input");
    if (input) {
      if (input.getAttribute("placeholder") !== labels.searchPlaceholder) {
        input.setAttribute("placeholder", labels.searchPlaceholder);
      }
      if (input.style && typeof input.style.setProperty === "function") {
        input.style.setProperty("min-height", "44px", "important");
        input.style.setProperty("height", "44px", "important");
      } else if (input.style) {
        input.style.minHeight = "44px";
        input.style.height = "44px";
      }
      if (show && mobileSearchQuery && input.value !== mobileSearchQuery) input.value = mobileSearchQuery;
    }
    return bar;
  }

  function openMobileSearch() {
    mobileSearchOpen = true;
    var trigger = root.document && root.document.getElementById("spv-native-search");
    if (trigger) trigger.hidden = true;
    var bar = ensureMobileSearchBar();
    var input =
      (bar && bar.querySelector && bar.querySelector("input[type='search']")) ||
      (root.document && root.document.getElementById("spv-native-mobile-search-input"));
    if (input && typeof input.focus === "function") {
      try {
        input.focus();
      } catch (e) {}
    }
    return { opened: true, method: "mobile-search" };
  }

  function closeMobileSearch() {
    mobileSearchOpen = false;
    mobileSearchQuery = "";
    filterMobileCards("");
    ensureMobileSearchBar();
    ensureSearchTrigger();
    return { opened: false };
  }

  function ensureSearchTrigger() {
    if (!root.document) return null;
    var button = root.document.getElementById("spv-native-search");
    var show = isSignedInWorkspace() && isNarrowMobile() && !mobileSearchOpen;
    if (!button) {
      button = root.document.createElement("button");
      button.id = "spv-native-search";
      button.type = "button";
      root.document.documentElement.appendChild(button);
      button.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        openMobileSearch();
      });
    }
    var labels = copy();
    if (button.hidden !== !show) button.hidden = !show;
    if (button.textContent !== labels.search) button.textContent = labels.search;
    if (button.getAttribute("aria-label") !== labels.search) button.setAttribute("aria-label", labels.search);
    if (button.getAttribute("title") !== labels.search) button.setAttribute("title", labels.search);
    if (button.style && typeof button.style.setProperty === "function") {
      button.style.setProperty("min-width", "44px", "important");
      button.style.setProperty("min-height", "44px", "important");
      button.style.setProperty("height", "44px", "important");
    } else if (button.style) {
      button.style.minWidth = "44px";
      button.style.minHeight = "44px";
      button.style.height = "44px";
    }
    return button;
  }

  function firstHref(selector) {
    var nodes = queryAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      if (isNativeChromeNode(nodes[i])) continue;
      var href = nodes[i].href || (nodes[i].getAttribute && nodes[i].getAttribute("href")) || "";
      if (href) return href;
    }
    return "";
  }

  function firstPhoneOrEmail(kind) {
    var href = kind === "tel" ? firstHref("a[href^='tel:']") : firstHref("a[href^='mailto:']");
    if (href) return href;
    var nodes = queryAll("a, span, div, p");
    var re = kind === "tel" ? /\+?[0-9][0-9\s().-]{6,}[0-9]/ : /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
    for (var i = 0; i < nodes.length; i++) {
      if (isNativeChromeNode(nodes[i])) continue;
      var text = String(nodes[i].textContent || "").trim();
      var match = text.match(re);
      if (!match) continue;
      if (kind === "tel") return "tel:" + match[0].replace(/[^\d+]/g, "");
      return "mailto:" + match[0];
    }
    return "";
  }

  var resolvedContactCache = {};

  function resolveLinkedPersonContact() {
    var path = String(currentUrl().pathname || "");
    if (path.indexOf("/object/opportunity/") !== 0) return null;
    if (resolvedContactCache[path]) return resolvedContactCache[path];
    var personLink = firstHref("a[href*='/object/person/']");
    if (!personLink) return null;
    var match = personLink.match(/\/object\/person\/([^/?#]+)/i);
    if (!match || !root.fetch) return null;
    var personId = match[1];
    resolvedContactCache[path] = { loading: true, email: "", phone: "" };
    var parsedUrl = currentUrl();
    var headers = { "Content-Type": "application/json" };
    var token = readAccessToken();
    if (token) headers.Authorization = "Bearer " + token;
    var gqlUrl = (parsedUrl.origin || AUTH_ORIGIN) + "/graphql";
    Promise.resolve(
      root.fetch(gqlUrl, {
        method: "POST",
        credentials: "include",
        headers: headers,
        body: JSON.stringify({
          query:
            "query SPVPersonContact($id: UUID!) { person(filter: { id: { eq: $id } }) { emails { primaryEmail } phones { primaryPhoneNumber } } }",
          variables: { id: personId },
        }),
      }),
    )
      .then(function (res) {
        return res && res.json ? res.json() : null;
      })
      .then(function (payload) {
        var person = payload && payload.data && payload.data.person;
        var email = person && person.emails && person.emails.primaryEmail ? "mailto:" + person.emails.primaryEmail : "";
        var phone = person && person.phones && person.phones.primaryPhoneNumber ? "tel:" + String(person.phones.primaryPhoneNumber).replace(/[^\d+]/g, "") : "";
        resolvedContactCache[path] = { loading: false, email: email, phone: phone };
        if (email || phone) ensureQuickActions();
      })
      .catch(function () {
        resolvedContactCache[path] = { loading: false, email: "", phone: "" };
      });
    return resolvedContactCache[path];
  }

  function clickNoteAddButton() {
    var btns = queryAll("button, [role='button'], a");
    for (var i = 0; i < btns.length; i++) {
      if (isNativeChromeNode(btns[i])) continue;
      var txt = String(
        ((btns[i].getAttribute && (btns[i].getAttribute("aria-label") || btns[i].getAttribute("title"))) || "") +
          " " +
          (btns[i].innerText || btns[i].textContent || ""),
      ).toLowerCase();
      if (/\b(add note|new note|create note|notiz hinzufügen|neue notiz)\b/.test(txt)) {
        return clickNode(btns[i]);
      }
    }
    var editor = queryAll("textarea, [contenteditable='true']");
    for (var e = 0; e < editor.length; e++) {
      if (isNativeChromeNode(editor[e])) continue;
      if (typeof editor[e].focus === "function") {
        editor[e].focus();
        return true;
      }
    }
    return false;
  }

  function openNoteComposer() {
    if (clickNoteAddButton()) return true;
    var candidates = queryAll("button, a, [role='button'], [role='tab']");
    for (var i = 0; i < candidates.length; i++) {
      if (isNativeChromeNode(candidates[i])) continue;
      var label = String(
        ((candidates[i].getAttribute && (candidates[i].getAttribute("aria-label") || candidates[i].getAttribute("title"))) || "") +
          " " +
          (candidates[i].innerText || candidates[i].textContent || ""),
      ).toLowerCase();
      if (/\b(note|notiz|notes|notizen)\b/.test(label)) {
        var clicked = clickNode(candidates[i]);
        if (clicked && typeof root.setTimeout === "function") {
          root.setTimeout(function () {
            if (!clickNoteAddButton()) {
              root.setTimeout(clickNoteAddButton, 300);
            }
          }, 150);
        }
        return clicked;
      }
    }
    return false;
  }

  function ensureQuickActions() {
    if (!root.document) return null;
    var bar = root.document.getElementById("spv-native-quick-actions");
    var show = isSignedInWorkspace() && isNarrowMobile() && isRecordDetailPath(currentUrl().pathname);
    if (!bar) {
      bar = root.document.createElement("div");
      bar.id = "spv-native-quick-actions";
      bar.setAttribute("role", "toolbar");
      root.document.documentElement.appendChild(bar);
      bar.addEventListener("click", function (event) {
        var target = event.target && event.target.closest ? event.target.closest("[data-spv-quick]") : event.target;
        if (!target || !target.getAttribute) return;
        var action = target.getAttribute("data-spv-quick");
        if (action === "note") {
          event.preventDefault();
          openNoteComposer();
        }
      });
    }
    var labels = copy();
    var phone = firstPhoneOrEmail("tel");
    var email = firstPhoneOrEmail("mailto");
    if (!phone || !email) {
      var linked = resolveLinkedPersonContact();
      if (linked) {
        if (!phone && linked.phone) phone = linked.phone;
        if (!email && linked.email) email = linked.email;
      }
    }
    var markup = "";
    if (phone) {
      markup += "<a data-spv-quick='call' href='" + phone + "'>" + labels.call + "</a>";
    }
    if (email) {
      markup += "<a data-spv-quick='email' href='" + email + "'>" + labels.email + "</a>";
    }
    markup += "<button type='button' data-spv-quick='note'>" + labels.note + "</button>";
    bar.hidden = !show;
    bar.setAttribute("aria-label", locale() === "de" ? "Schnellaktionen" : "Quick actions");
    if (bar.getAttribute("data-spv-quick-markup") !== markup) {
      bar.setAttribute("data-spv-quick-markup", markup);
      bar.innerHTML = markup;
    }
    return { visible: show, phone: phone, email: email };
  }

  function defaultDealStages() {
    return locale() === "de"
      ? ["Neu", "Screening", "Meeting", "Angebot", "Kunde", "Verloren"]
      : ["New", "Screening", "Meeting", "Proposal", "Customer", "Lost"];
  }

  function collectStageOptions() {
    var options = [];
    var seen = {};
    var nodes = queryAll(
      "[role='option'], [role='menuitem'], [data-testid*='select-option'], [data-testid*='option']",
    );
    for (var i = 0; i < nodes.length; i++) {
      if (isNativeChromeNode(nodes[i])) continue;
      var text = nodeText(nodes[i]);
      if (!text || seen[text.toLowerCase()]) continue;
      seen[text.toLowerCase()] = true;
      options.push(text);
    }
    if (options.length) return options;
    var defaults = defaultDealStages();
    var cards = collectMobileRecords();
    for (var c = 0; c < cards.length; c++) {
      var stage = cards[c].stage;
      if (stage && !seen[stage.toLowerCase()]) {
        seen[stage.toLowerCase()] = true;
        defaults.unshift(stage);
      }
    }
    return defaults;
  }

  function findStageControl(context) {
    var scopeNodes = [];
    if (context && context.sourceIndex >= 0) {
      var records = collectMobileRecords();
      if (records[context.sourceIndex] && records[context.sourceIndex].source) {
        scopeNodes.push(records[context.sourceIndex].source);
      }
    }
    if (context && context.href) {
      var links = queryAll("a[href]");
      for (var i = 0; i < links.length; i++) {
        var href = links[i].href || (links[i].getAttribute && links[i].getAttribute("href")) || "";
        if (href && context.href.indexOf(href) !== -1) {
          scopeNodes.push(links[i].parentElement || links[i]);
        }
      }
    }
    var searchRoots = scopeNodes.length ? scopeNodes : [root.document];
    for (var r = 0; r < searchRoots.length; r++) {
      var rootNode = searchRoots[r];
      var candidates = [];
      try {
        if (rootNode.querySelectorAll) {
          candidates = Array.prototype.slice.call(
            rootNode.querySelectorAll("button, [role='button'], [class*='Chip'], [class*='chip'], [data-testid*='select'], span, div"),
          );
        }
      } catch (e) {}
      if (!candidates.length) candidates = queryAll("button, [role='button'], [class*='Chip'], [class*='chip'], span, div");
      for (var c = 0; c < candidates.length; c++) {
        if (isNativeChromeNode(candidates[c])) continue;
        var label = (
          ((candidates[c].getAttribute &&
            (candidates[c].getAttribute("aria-label") || candidates[c].getAttribute("title"))) ||
            "") +
          " " +
          nodeText(candidates[c])
        ).toLowerCase();
        if (looksLikeStage(nodeText(candidates[c])) || /\b(stage|phase|status)\b/.test(label)) {
          return candidates[c];
        }
      }
    }
    return null;
  }

  var STAGE_ALIASES = {
    new: ["new", "neu", "incoming", "eingehend"],
    neu: ["new", "neu", "incoming", "eingehend"],
    incoming: ["incoming", "new", "neu", "eingehend"],
    screening: ["screening", "qualifizierung", "qualification"],
    meeting: ["meeting"],
    proposal: ["proposal", "angebot"],
    angebot: ["proposal", "angebot"],
    customer: ["customer", "kunde", "won", "gewonnen"],
    kunde: ["customer", "kunde", "won", "gewonnen"],
    lost: ["lost", "verloren"],
    verloren: ["lost", "verloren"],
  };

  function clickStageOption(stage) {
    var wanted = String(stage || "")
      .trim()
      .toLowerCase();
    var aliases = STAGE_ALIASES[wanted] || [wanted];
    var options = queryAll("[role='option'], [role='menuitem'], [data-testid*='option'], button, li, div, span");
    for (var i = 0; i < options.length; i++) {
      if (isNativeChromeNode(options[i])) continue;
      if (options[i].children && options[i].children.length > 2) continue;
      var txt = nodeText(options[i]).toLowerCase();
      if (aliases.indexOf(txt) !== -1) {
        return clickNode(options[i]);
      }
    }
    return false;
  }

  function applyDealStage(stage) {
    var control = findStageControl(stagePickerState);
    var opened = control ? clickNode(control) : false;
    var applied = clickStageOption(stage);
    if (!applied && opened) {
      try {
        root.setTimeout(function () {
          clickStageOption(stage);
        }, 80);
      } catch (e) {}
    }
    stagePickerState.stage = stage;
    closeStagePicker();
    applyMobileRecordCards();
    return { applied: applied || opened, stage: stage, openedMenu: opened };
  }

  function ensureStageSheet() {
    if (!root.document) return null;
    var sheet = root.document.getElementById("spv-native-stage-sheet");
    if (!sheet) {
      sheet = root.document.createElement("div");
      sheet.id = "spv-native-stage-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-modal", "true");
      sheet.hidden = true;
      root.document.documentElement.appendChild(sheet);
      sheet.addEventListener("click", function (event) {
        var option =
          event.target && event.target.closest ? event.target.closest("[data-spv-stage-option]") : null;
        if (option) {
          event.preventDefault();
          applyDealStage(option.getAttribute("data-spv-stage-option") || nodeText(option));
          return;
        }
        if (event.target === sheet || (event.target && event.target.getAttribute && event.target.getAttribute("data-spv-stage-close"))) {
          closeStagePicker();
        }
      });
    }
    return sheet;
  }

  function openStagePicker(context) {
    stagePickerState = {
      href: (context && context.href) || "",
      stage: (context && context.stage) || "",
      sourceIndex: context && typeof context.sourceIndex === "number" ? context.sourceIndex : -1,
    };
    var sheet = ensureStageSheet();
    if (!sheet) return { opened: false };
    var labels = copy();
    var options = collectStageOptions();
    var markup =
      "<div class='spv-stage-sheet-panel'>" +
      "<h2>" +
      escapeHtml(labels.changeStage) +
      "</h2>";
    for (var i = 0; i < options.length; i++) {
      var selected = options[i].toLowerCase() === String(stagePickerState.stage || "").toLowerCase();
      markup +=
        "<button type='button' data-spv-stage-option='" +
        escapeHtml(options[i]) +
        "' aria-pressed='" +
        (selected ? "true" : "false") +
        "'>" +
        escapeHtml(options[i]) +
        "</button>";
    }
    markup +=
      "<button type='button' data-spv-stage-close='true'>" + escapeHtml(labels.searchClose) + "</button></div>";
    sheet.setAttribute("data-spv-stage-markup", markup);
    sheet.innerHTML = markup;
    sheet.hidden = false;
    sheet.setAttribute("aria-label", labels.changeStage);
    return { opened: true, stage: stagePickerState.stage, options: options };
  }

  function closeStagePicker() {
    var sheet = root.document && root.document.getElementById("spv-native-stage-sheet");
    if (sheet) sheet.hidden = true;
    return { opened: false };
  }

  function bindDealStageChips() {
    if (!root.document || root.document.__spvStageBound) return;
    root.document.__spvStageBound = true;
    if (!root.document.addEventListener) return;
    root.document.addEventListener(
      "click",
      function (event) {
        if (!isSignedInWorkspace() || !isNarrowMobile()) return;
        var path = String(currentUrl().pathname || "").toLowerCase();
        if (path.indexOf("/object/opportunity/") !== 0 && path.indexOf("/objects/opportunities") !== 0) return;
        var target = event.target;
        if (!target) return;
        if (isNativeChromeNode(target) && !(target.closest && target.closest("#spv-native-mobile-cards"))) return;
        var chip = target.closest
          ? target.closest("[data-spv-stage-chip], [class*='Chip'], [class*='chip'], button, [role='button']")
          : null;
        if (!chip) {
          var walk = target;
          var hops = 0;
          while (walk && hops < 4 && walk !== root.document.body) {
            if (!isNativeChromeNode(walk) && looksLikeStage(nodeText(walk))) {
              chip = walk;
              break;
            }
            walk = walk.parentElement;
            hops += 1;
          }
        }
        if (!chip || isNativeChromeNode(chip)) return;
        var text = nodeText(chip);
        var label = (
          ((chip.getAttribute && (chip.getAttribute("aria-label") || chip.getAttribute("title"))) || "") +
          " " +
          text
        ).toLowerCase();
        if (!looksLikeStage(text) && !/\b(stage|phase)\b/.test(label) && !(chip.getAttribute && chip.getAttribute("data-spv-stage-chip"))) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        openStagePicker({
          href: (chip.getAttribute && chip.getAttribute("data-href")) || currentUrl().href,
          stage: (chip.getAttribute && chip.getAttribute("data-stage")) || text,
        });
      },
      true,
    );
  }

  function applyMobileWorkspaceChrome() {
    if (!root.document) return { applied: false };
    if (root.SPVAppPreferences && root.SPVAppPreferences.detectLocale) {
      var lang = locale();
      if (root.document.documentElement && root.document.documentElement.lang !== lang) {
        root.document.documentElement.lang = lang;
      }
    }
    cleanNotFoundDemoData();
    applyEmptyFieldCleanup();
    applyWorkspaceUiLocalization();
    applyUntitledTaskFallback();
    enhanceNoteCards();
    applyMobileRecordCards();
    ensureSearchTrigger();
    ensureMobileSearchBar();
    ensureQuickActions();
    bindDealStageChips();
    return { applied: true, locale: locale() };
  }

  function overlayOpen() {
    var overlays = queryAll(
      "[role='dialog'], [aria-modal='true'], [data-spv-mobile-sidebar='true'], #navigation-drawer-input:checked",
    );
    for (var i = 0; i < overlays.length; i++) {
      var node = overlays[i];
      if (node.hidden) continue;
      if (node.getAttribute && node.getAttribute("aria-hidden") === "true") continue;
      return node;
    }
    return null;
  }

  function closeOpenOverlay() {
    var stageSheet = root.document && root.document.getElementById("spv-native-stage-sheet");
    if (stageSheet && !stageSheet.hidden) {
      closeStagePicker();
      return true;
    }
    if (mobileSearchOpen) {
      closeMobileSearch();
      return true;
    }
    var overlay = overlayOpen();
    if (!overlay) return false;
    var closer = null;
    if (overlay.querySelector) {
      closer = overlay.querySelector(
        "button[aria-label*='Close' i], button[aria-label*='Schließen' i], button[aria-label*='Dismiss' i], [data-spv-account-close]",
      );
    }
    if (closer && clickNode(closer)) return true;
    if (overlay.id === "navigation-drawer-input") {
      overlay.checked = false;
      return true;
    }
    try {
      if (root.document && root.KeyboardEvent) {
        root.document.dispatchEvent(new root.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return true;
      }
    } catch (e) {}
    if (overlay.getAttribute) overlay.setAttribute("aria-hidden", "true");
    overlay.hidden = true;
    return true;
  }

  function handleBackButton() {
    if (closeOpenOverlay()) return true;
    return false;
  }

  function sync() {
    if (!root.document) return;
    injectStyle();
    var parsed = currentUrl();
    if (isWorkspaceHost(parsed.hostname) && !isLoginPath(parsed.pathname)) {
      if (isNarrowViewport()) dismissDesktopSidebar();
      if (shouldLandInWorkspace()) landInWorkspace({ navigate: true });
    }
    renderAccountPanel();
    applyMobileWorkspaceChrome();
  }

  function hookHistory() {
    if (historyHooked || !root.history) return;
    historyHooked = true;
    var wrap = function (name) {
      var original = root.history[name];
      if (typeof original !== "function") return;
      root.history[name] = function () {
        var result = original.apply(this, arguments);
        sync();
        return result;
      };
    };
    wrap("pushState");
    wrap("replaceState");
    if (root.addEventListener) root.addEventListener("popstate", sync);
  }

  function start() {
    if (started) return;
    started = true;
    if (!isNative() && !root.__SPV_WORKSPACE_ALLOW_NON_NATIVE) return;
    hookHistory();
    sync();
    if (root.document && root.MutationObserver) {
      var observer = new root.MutationObserver(function () {
        renderAccountPanel();
        applyMobileWorkspaceChrome();
        if (isNarrowViewport()) dismissDesktopSidebar();
      });
      observer.observe(root.document.documentElement, { childList: true, subtree: true });
    }
    if (root.addEventListener) {
      root.addEventListener("spv:locale-changed", function (event) {
        var next = event && event.detail && event.detail.locale;
        if (root.SPVAppPreferences && root.SPVAppPreferences.syncCrmLocale) {
          root.SPVAppPreferences.syncCrmLocale(next === "de" ? "de" : next === "en" ? "en" : locale());
        }
        renderAccountPanel();
        applyMobileWorkspaceChrome();
        if (root.SPVBottomNav && root.SPVBottomNav.render) root.SPVBottomNav.render();
        if (root.SPVNative && root.SPVNative.applyNativeLoginFooter) {
          root.SPVNative.applyNativeLoginFooter();
        }
        if (root.SPVNative && root.SPVNative.applyLoginChromeLocalization) {
          root.SPVNative.applyLoginChromeLocalization();
        }
      });
    }
  }

  function resetForTests() {
    started = false;
    landed = false;
    historyHooked = false;
    mobileSearchOpen = false;
    mobileSearchQuery = "";
    stagePickerState = { href: "", stage: "", sourceIndex: -1 };
    if (root.document) root.document.__spvStageBound = false;
  }

  var api = {
    ACCOUNT_PANEL_ID: ACCOUNT_PANEL_ID,
    ACCOUNT_DELETION_URL: ACCOUNT_DELETION_URL,
    LEGAL: LEGAL,
    LANDING_PATH: LANDING_PATH,
    locale: locale,
    isNarrowViewport: isNarrowViewport,
    isProfilePath: isProfilePath,
    isWorkspaceHost: isWorkspaceHost,
    shouldLandInWorkspace: shouldLandInWorkspace,
    dismissDesktopSidebar: dismissDesktopSidebar,
    landInWorkspace: landInWorkspace,
    findLogoutControl: findLogoutControl,
    clearNativeSession: clearNativeSession,
    signOut: signOut,
    setLocale: setLocale,
    syncSignedInWorkspaceLocale: syncSignedInWorkspaceLocale,
    readAccessToken: readAccessToken,
    readWorkspaceMemberId: readWorkspaceMemberId,
    renderAccountPanel: renderAccountPanel,
    soloPlanState: soloPlanState,
    detectAccountKind: detectAccountKind,
    untitledTaskLabel: untitledTaskLabel,
    applyUntitledTaskFallback: applyUntitledTaskFallback,
    applyEmptyFieldCleanup: applyEmptyFieldCleanup,
    cleanNotFoundDemoData: cleanNotFoundDemoData,
    applyWorkspaceUiLocalization: applyWorkspaceUiLocalization,
    applyMobileRecordCards: applyMobileRecordCards,
    collectMobileRecords: collectMobileRecords,
    renderMobileRecordCards: renderMobileRecordCards,
    openQuickSearch: openQuickSearch,
    openMobileSearch: openMobileSearch,
    closeMobileSearch: closeMobileSearch,
    filterMobileCards: filterMobileCards,
    ensureSearchTrigger: ensureSearchTrigger,
    ensureMobileSearchBar: ensureMobileSearchBar,
    openStagePicker: openStagePicker,
    closeStagePicker: closeStagePicker,
    applyDealStage: applyDealStage,
    ensureQuickActions: ensureQuickActions,
    applyMobileWorkspaceChrome: applyMobileWorkspaceChrome,
    closeOpenOverlay: closeOpenOverlay,
    handleBackButton: handleBackButton,
    sync: sync,
    start: start,
    resetForTests: resetForTests,
  };

  root.SPVNativeWorkspace = api;
  root.SPVNative = root.SPVNative || {};
  root.SPVNative.signOut = signOut;
  root.SPVNative.clearSessionCookies = clearNativeSession;
  root.SPVNative.signOutNative = signOut;
  root.SPVNative.setLocale = setLocale;
  root.SPVNative.handleBackButton = handleBackButton;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root.document) {
    if (root.document.readyState === "loading") {
      root.document.addEventListener("DOMContentLoaded", start);
    } else {
      start();
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
