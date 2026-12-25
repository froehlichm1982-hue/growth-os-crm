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
      var width =
        (root.innerWidth || 0) ||
        (root.document && root.document.documentElement && root.document.documentElement.clientWidth) ||
        0;
      return width > 0 && width <= 820;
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
        }
      : {
          account: "Account",
          language: "Language",
          signOut: "Sign out",
          privacy: "Privacy",
          terms: "Terms",
          support: "Support",
          deleteAccount: "Delete account",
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
      "@media (max-width:820px){html.growth-os-native.spv-mobile-sidebar-dismissed [data-spv-mobile-sidebar='true']:not([id^='spv-']):not([id^='spv-'] *){display:none!important;visibility:hidden!important;pointer-events:none!important}}" +
      "html.growth-os-native #spv-native-bottom-nav:not([hidden]){display:flex!important;visibility:visible!important;pointer-events:auto!important}";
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
      if (names[i].indexOf("data-spv-") === 0 && names[i] !== "data-spv-mobile-sidebar") {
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
      "aside, [id*='navigation-drawer'], [class*='NavigationDrawer'], nav[aria-label*='Navigation' i], nav[aria-label*='Seitenleiste' i]",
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
      return clean;
    };
    if (root.SPVAppPreferences && root.SPVAppPreferences.setLocale) {
      return root.SPVAppPreferences.setLocale(clean).then(apply);
    }
    return Promise.resolve(apply());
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
      "</div>";
    if (panel.getAttribute("data-spv-account-markup") !== markup) {
      panel.setAttribute("data-spv-account-markup", markup);
      panel.innerHTML = markup;
    }
    return { visible: true, locale: lang };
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
        if (root.SPVBottomNav && root.SPVBottomNav.render) root.SPVBottomNav.render();
        if (root.SPVNative && root.SPVNative.applyNativeLoginFooter) {
          root.SPVNative.applyNativeLoginFooter();
        }
      });
    }
  }

  function resetForTests() {
    started = false;
    landed = false;
    historyHooked = false;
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
    renderAccountPanel: renderAccountPanel,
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
