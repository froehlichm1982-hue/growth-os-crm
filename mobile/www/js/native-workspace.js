(function (root) {
  var AUTH_HOST = "crm.scalepoint-ventures.com";
  var AUTH_HOST_SUFFIX = ".crm.scalepoint-ventures.com";
  var AUTH_ORIGIN = "https://crm.scalepoint-ventures.com";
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
      "@media (max-width:820px){html.growth-os-native.spv-mobile-sidebar-dismissed [data-spv-mobile-sidebar='true']{display:none!important;visibility:hidden!important;pointer-events:none!important}}";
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

  function dismissDesktopSidebar() {
    if (!root.document || !isNarrowViewport()) return { dismissed: false, reason: "wide" };
    var dismissed = false;
    var drawerInput = root.document.getElementById("navigation-drawer-input");
    if (drawerInput && drawerInput.checked) {
      drawerInput.checked = false;
      dismissed = true;
    }
    var candidates = queryAll(
      "button[aria-label], [role='button'][aria-label], button[aria-expanded='true']",
    );
    for (var i = 0; i < candidates.length; i++) {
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
      drawers[d].setAttribute("data-spv-mobile-sidebar", "true");
      dismissed = true;
    }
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
      root.location.href = next;
    }
    return { landed: true, url: next };
  }

  function findLogoutControl() {
    var nodes = queryAll("a, button, [role='button'], [role='menuitem']");
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.closest && node.closest("#" + ACCOUNT_PANEL_ID)) continue;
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

  function signOut() {
    var existing = findLogoutControl();
    if (existing && clickNode(existing)) {
      if (root.SPVAppPreferences && root.SPVAppPreferences.clearWorkspace) {
        root.SPVAppPreferences.clearWorkspace().catch(function () {});
      }
      return Promise.resolve({ ok: true, method: "control" });
    }
    var parsed = currentUrl();
    if (isProfilePath(parsed.pathname) === false && isWorkspaceHost(parsed.hostname) && root.location) {
      root.location.href = parsed.origin + "/settings/profile";
      return Promise.resolve({ ok: true, method: "profile" });
    }
    if (root.SPVAppPreferences && root.SPVAppPreferences.clearWorkspace) {
      root.SPVAppPreferences.clearWorkspace().catch(function () {});
    }
    if (root.location) {
      root.location.href = AUTH_ORIGIN + "/welcome";
    }
    return Promise.resolve({ ok: true, method: "welcome" });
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
      renderAccountPanel();
      if (root.SPVBottomNav && root.SPVBottomNav.render) root.SPVBottomNav.render();
      if (root.SPVNative && root.SPVNative.applyNativeLoginFooter) {
        root.SPVNative.applyNativeLoginFooter();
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
      root.addEventListener("spv:locale-changed", function () {
        renderAccountPanel();
        if (root.SPVBottomNav && root.SPVBottomNav.render) root.SPVBottomNav.render();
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
