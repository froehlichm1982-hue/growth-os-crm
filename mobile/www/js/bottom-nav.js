(function (root) {
  var AUTH_HOST = "crm.scalepoint-ventures.com";
  var AUTH_HOST_SUFFIX = ".crm.scalepoint-ventures.com";
  var AUTH_ORIGIN = "https://crm.scalepoint-ventures.com";
  var NAV_ID = "spv-native-bottom-nav";
  var STYLE_ID = "spv-native-bottom-nav-style";
  var ACTIVE_CLASS = "spv-native-bottom-nav";
  var TABS = [
    { id: "deals", path: "/objects/opportunities", en: "Deals", de: "Deals" },
    { id: "contacts", path: "/objects/people", en: "Contacts", de: "Kontakte" },
    { id: "tasks", path: "/objects/tasks", en: "Tasks", de: "Aufgaben" },
    { id: "profile", path: "/settings/profile", en: "Profile", de: "Profil" },
  ];
  var started = false;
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
      var lang = (root.document && root.document.documentElement && root.document.documentElement.lang) ||
        (root.navigator && root.navigator.language) ||
        "en";
      return String(lang).toLowerCase().indexOf("de") === 0 ? "de" : "en";
    } catch (e) {
      return "en";
    }
  }

  function tabLabel(tab, lang) {
    return lang === "de" ? tab.de : tab.en;
  }

  function activeTabId(pathname) {
    var path = String(pathname || "/").toLowerCase();
    for (var i = 0; i < TABS.length; i++) {
      if (path === TABS[i].path || path.indexOf(TABS[i].path + "/") === 0) {
        return TABS[i].id;
      }
    }
    if (path.indexOf("/settings") === 0) return "profile";
    return "";
  }

  function shouldShowBottomNav(urlLike) {
    var parsed;
    try {
      parsed = urlLike ? new URL(urlLike, AUTH_ORIGIN) : currentUrl();
    } catch (e) {
      return false;
    }
    if (!isCrmHost(parsed.hostname)) return false;
    if (isLoginPath(parsed.pathname)) return false;
    return true;
  }

  function workspaceOrigin() {
    var parsed = currentUrl();
    if (isCrmHost(parsed.hostname)) return parsed.origin;
    return AUTH_ORIGIN;
  }

  function tabHref(tab) {
    return workspaceOrigin() + tab.path;
  }

  function injectStyle() {
    if (!root.document || root.document.getElementById(STYLE_ID)) return;
    var style = root.document.createElement("style");
    style.id = STYLE_ID;
    style.textContent =
      "html." + ACTIVE_CLASS + " .sf2sygb," +
      "html." + ACTIVE_CLASS + " .sisuop5," +
      "html." + ACTIVE_CLASS + " .sqdn5k7," +
      "html." + ACTIVE_CLASS + " [data-spv-hide-web-pill='true']{display:none!important;height:0!important;pointer-events:none!important}" +
      "html." + ACTIVE_CLASS + " body,html." + ACTIVE_CLASS + " #root{padding-bottom:calc(104px + env(safe-area-inset-bottom,0px))!important;scroll-padding-bottom:calc(104px + env(safe-area-inset-bottom,0px))}" +
      "html." + ACTIVE_CLASS + " #growth-os-native-billing-chip{bottom:calc(76px + env(safe-area-inset-bottom,0px))}" +
      "#" + NAV_ID + "{position:fixed;left:0;right:0;bottom:0;z-index:2147483645;display:flex;align-items:stretch;justify-content:space-around;gap:0;min-height:56px;padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px));background:#F5F5F0;border-top:1px solid rgba(17,30,50,0.12);box-shadow:0 -8px 24px rgba(17,30,50,0.08);font:600 11px/1.2 Inter,system-ui,sans-serif}" +
      "#" + NAV_ID + "[hidden]{display:none!important}" +
      "#" + NAV_ID + " a{flex:1 1 0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:48px;color:#111E32;text-decoration:none;border-radius:12px}" +
      "#" + NAV_ID + " a[aria-current='page']{color:#469189;background:rgba(70,145,137,0.12)}" +
      "#" + NAV_ID + " .spv-nav-icon{width:22px;height:22px;display:block;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}" +
      "#" + NAV_ID + " .spv-nav-label{letter-spacing:0.01em}";
    (root.document.head || root.document.documentElement).appendChild(style);
  }

  function iconSvg(id) {
    var open = '<svg class="spv-nav-icon" viewBox="0 0 24 24" aria-hidden="true">';
    if (id === "deals") {
      return open +
        '<rect x="3.5" y="7.25" width="17" height="12.25" rx="2"></rect>' +
        '<path d="M8.25 7.25V5.9A1.9 1.9 0 0 1 10.15 4h3.7A1.9 1.9 0 0 1 15.75 5.9v1.35"></path>' +
        '<path d="M3.5 12.1h17"></path>' +
        "</svg>";
    }
    if (id === "contacts") {
      return open +
        '<path d="M16 20.25v-1.4a3.6 3.6 0 0 0-3.6-3.6H6.6A3.6 3.6 0 0 0 3 18.85v1.4"></path>' +
        '<circle cx="9.5" cy="8" r="3.15"></circle>' +
        '<path d="M21 20.25v-1.35a3.4 3.4 0 0 0-2.55-3.28"></path>' +
        '<path d="M16.15 5.05a3.15 3.15 0 0 1 0 5.9"></path>' +
        "</svg>";
    }
    if (id === "tasks") {
      return open +
        '<rect x="4" y="4" width="16" height="16" rx="2.2"></rect>' +
        '<path d="m8.1 12.15 2.45 2.45 5.35-5.4"></path>' +
        "</svg>";
    }
    return open +
      '<circle cx="12" cy="12" r="8.25"></circle>' +
      '<circle cx="12" cy="10" r="2.7"></circle>' +
      '<path d="M7.15 17.55a5.7 5.7 0 0 1 9.7 0"></path>' +
      "</svg>";
  }

  function hideWebPill(doc) {
    var scope = doc || root.document;
    if (!scope || !scope.querySelectorAll) return;
    var nodes = scope.querySelectorAll(".sf2sygb, .sisuop5, nav.sisuop5");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute("data-spv-hide-web-pill", "true");
    }
  }

  function ensureNav() {
    if (!root.document) return null;
    injectStyle();
    var nav = root.document.getElementById(NAV_ID);
    if (nav) return nav;
    nav = root.document.createElement("nav");
    nav.id = NAV_ID;
    nav.setAttribute("aria-label", locale() === "de" ? "App-Navigation" : "App navigation");
    nav.hidden = true;
    var lang = locale();
    for (var i = 0; i < TABS.length; i++) {
      var tab = TABS[i];
      var link = root.document.createElement("a");
      link.href = tabHref(tab);
      link.setAttribute("data-spv-tab", tab.id);
      link.innerHTML = iconSvg(tab.id) + '<span class="spv-nav-label"></span>';
      link.querySelector(".spv-nav-label").textContent = tabLabel(tab, lang);
      nav.appendChild(link);
    }
    root.document.documentElement.appendChild(nav);
    nav.addEventListener("click", onNavClick);
    return nav;
  }

  function onNavClick(event) {
    var link = event.target && event.target.closest ? event.target.closest("a[data-spv-tab]") : null;
    if (!link) return;
    event.preventDefault();
    var href = link.href;
    if (root.SPVAppPreferences && root.SPVAppPreferences.captureCurrentContext) {
      root.SPVAppPreferences.captureCurrentContext().catch(function () {});
    }
    if (root.location) root.location.href = href;
  }

  function render() {
    if (!root.document) return { visible: false };
    var show = (isNative() || root.__SPV_BOTTOM_NAV_ALLOW_NON_NATIVE) && shouldShowBottomNav();
    var nav = ensureNav();
    if (!nav) return { visible: false };
    var lang = locale();
    var parsed = currentUrl();
    var active = activeTabId(parsed.pathname);
    var links = nav.querySelectorAll("a[data-spv-tab]");
    for (var i = 0; i < TABS.length; i++) {
      var tab = TABS[i];
      var link = links[i];
      if (!link) continue;
      var nextHref = tabHref(tab);
      if (link.getAttribute("href") !== nextHref && link.href !== nextHref) {
        link.href = nextHref;
      }
      var label = link.querySelector(".spv-nav-label");
      var nextLabel = tabLabel(tab, lang);
      if (label && label.textContent !== nextLabel) label.textContent = nextLabel;
      if (active === tab.id) {
        if (link.getAttribute("aria-current") !== "page") link.setAttribute("aria-current", "page");
      } else if (link.getAttribute("aria-current")) {
        link.removeAttribute("aria-current");
      }
    }
    nav.hidden = !show;
    if (show) {
      root.document.documentElement.classList.add(ACTIVE_CLASS);
      hideWebPill(root.document);
    } else {
      root.document.documentElement.classList.remove(ACTIVE_CLASS);
    }
    return { visible: show, active: active, locale: lang };
  }

  function hookHistory() {
    if (historyHooked || !root.history) return;
    historyHooked = true;
    var wrap = function (name) {
      var original = root.history[name];
      if (typeof original !== "function") return;
      root.history[name] = function () {
        var result = original.apply(this, arguments);
        render();
        if (root.SPVAppPreferences && root.SPVAppPreferences.captureCurrentContext) {
          root.SPVAppPreferences.captureCurrentContext().catch(function () {});
        }
        return result;
      };
    };
    wrap("pushState");
    wrap("replaceState");
    if (root.addEventListener) {
      root.addEventListener("popstate", render);
      root.addEventListener("spv:locale-changed", render);
    }
  }

  function start() {
    if (started) return;
    started = true;
    if (!isNative() && !root.__SPV_BOTTOM_NAV_ALLOW_NON_NATIVE) return;
    hookHistory();
    render();
    if (root.document && root.MutationObserver) {
      var observer = new root.MutationObserver(function () {
        if (root.document.documentElement.classList.contains(ACTIVE_CLASS)) {
          hideWebPill(root.document);
        }
      });
      observer.observe(root.document.documentElement, { childList: true, subtree: true });
    }
  }

  function resetForTests() {
    started = false;
    historyHooked = false;
  }

  var api = {
    TABS: TABS,
    NAV_ID: NAV_ID,
    ACTIVE_CLASS: ACTIVE_CLASS,
    isLoginPath: isLoginPath,
    isCrmHost: isCrmHost,
    shouldShowBottomNav: shouldShowBottomNav,
    activeTabId: activeTabId,
    tabLabel: tabLabel,
    locale: locale,
    hideWebPill: hideWebPill,
    render: render,
    start: start,
    resetForTests: resetForTests,
  };

  root.SPVBottomNav = api;
  root.SPVNative = root.SPVNative || {};
  root.SPVNative.renderBottomNav = render;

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
