
(function () {
  var APP_HOSTS = [
    "crm.scalepoint-ventures.com",
    "portal.scalepoint-ventures.com",
    "sign.scalepoint-ventures.com",
  ];
  var APP_HOST_SUFFIXES = [
    ".crm.scalepoint-ventures.com",
    ".portal.scalepoint-ventures.com",
  ];
  var BILLING_HOST_PARTS = [
    "stripe.com",
    "billing.scalepoint-ventures.com",
  ];
  var PURCHASE_TEXT =
    /\b(upgrade|subscribe|checkout|buy now|purchase|start paid|zahlungspflichtig|jetzt upgraden|abo abschlie)/i;

  function cap() {
    return window.Capacitor;
  }

  function isNative() {
    try {
      if (cap() && typeof cap().isNativePlatform === "function") {
        return cap().isNativePlatform();
      }
    } catch (e) {}
    return /GrowthOSCRMNative/i.test(navigator.userAgent || "");
  }

  function hostnameOf(url) {
    try {
      return new URL(url, window.location.href).hostname.toLowerCase();
    } catch (e) {
      return "";
    }
  }

  function isAppHost(host) {
    if (!host) return false;
    var normalized = String(host).toLowerCase();
    if (APP_HOSTS.indexOf(normalized) !== -1) return true;
    for (var i = 0; i < APP_HOST_SUFFIXES.length; i++) {
      var suffix = APP_HOST_SUFFIXES[i];
      if (normalized.length > suffix.length && normalized.slice(-suffix.length) === suffix) {
        return true;
      }
    }
    return false;
  }

  function isBillingUrl(url) {
    var host = hostnameOf(url);
    var href = String(url || "").toLowerCase();
    if (BILLING_HOST_PARTS.some(function (part) { return host.indexOf(part) !== -1; })) {
      return true;
    }
    return /checkout=|\/settings\/(billing|plan)|stripe/.test(href) &&
      /upgrade|checkout|portal|subscribe/.test(href);
  }

  function plugin(name) {
    var c = cap();
    return c && c.Plugins ? c.Plugins[name] : null;
  }

  function openExternal(url) {
    var Browser = plugin("Browser");
    if (Browser && Browser.open) {
      return Browser.open({ url: url });
    }
    window.open(url, "_blank", "noopener,noreferrer");
    return Promise.resolve();
  }

  function hidePurchaseUi(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll("a, button, [role='button']");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var href = el.getAttribute && (el.getAttribute("href") || "");
      var label = ((el.innerText || el.textContent || "") + " " + (el.getAttribute("aria-label") || "")).trim();
      if ((href && isBillingUrl(href)) || PURCHASE_TEXT.test(label)) {
        el.setAttribute("data-native-hide-purchase", "true");
        el.style.setProperty("display", "none", "important");
      }
    }
  }

  function ensureBanner() {
    if (document.getElementById("growth-os-native-banner")) return;
    var banner = document.createElement("div");
    banner.id = "growth-os-native-banner";
    banner.hidden = true;
    banner.setAttribute("role", "status");
    banner.textContent = "You are offline. Reconnect to continue in ScalePoint CRM.";
    document.documentElement.appendChild(banner);
  }

  function setOffline(offline) {
    ensureBanner();
    var banner = document.getElementById("growth-os-native-banner");
    if (banner) banner.hidden = !offline;
  }

  function ensureBillingChip() {
    var path = (window.location.pathname || "") + (window.location.search || "");
    var onPlan = /settings\/(plan|billing)|checkout=success/i.test(path);
    var chip = document.getElementById("growth-os-native-billing-chip");
    if (!onPlan) {
      if (chip) chip.hidden = true;
      return;
    }
    if (!chip) {
      chip = document.createElement("div");
      chip.id = "growth-os-native-billing-chip";
      chip.setAttribute("data-growth-os-native-billing", "true");
      chip.textContent = "Managed by company administrator on the web.";
      document.documentElement.appendChild(chip);
    }
    chip.hidden = false;
  }

  function interceptClicks(event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var ssoControl = target.closest(
      "a, button, [role='button'], [role='link'], [data-provider], [onclick]",
    );
    if (ssoControl && window.SPVMobileSso) {
      var controlHref =
        ssoControl.href ||
        (ssoControl.getAttribute &&
          (ssoControl.getAttribute("href") || ssoControl.getAttribute("data-href"))) ||
        "";
      if (controlHref && window.SPVMobileSso.interceptSsoNavigation(controlHref)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      var path = (window.location.pathname || "").toLowerCase();
      var onAuthScreen = path === "/" || /welcome|sign-?in|login|auth/.test(path);
      var controlHint = (
        (ssoControl.getAttribute("data-provider") || "") +
        " " +
        (ssoControl.getAttribute("aria-label") || "") +
        " " +
        (ssoControl.innerText || ssoControl.textContent || "")
      ).toLowerCase();
      var hintedProvider = /\bapple\b/.test(controlHint)
        ? "apple"
        : /\bgoogle\b/.test(controlHint)
          ? "google"
          : "";
      if (hintedProvider && (onAuthScreen || /continue with google|mit google|sign in with google/.test(controlHint))) {
        if (window.SPVNative && window.SPVNative.startMobileSso) {
          event.preventDefault();
          event.stopPropagation();
          window.SPVNative.startMobileSso(hintedProvider, {}).catch(function () {});
          return;
        }
      }
    }

    var link = target.closest("a[href]");
    if (!link) return;
    var href = link.href;
    if (!href || href.indexOf("javascript:") === 0) return;
    if (isBillingUrl(href)) {
      event.preventDefault();
      event.stopPropagation();
      ensureBillingChip();
      var chip = document.getElementById("growth-os-native-billing-chip");
      if (chip) {
        chip.hidden = false;
        chip.textContent = "Managed by company administrator on the web.";
      }
      return;
    }
    var host = hostnameOf(href);
    if (host && !isAppHost(host) && /^https?:/i.test(href)) {
      event.preventDefault();
      event.stopPropagation();
      openExternal(href);
    }
  }

  function injectCss() {
    if (document.getElementById("growth-os-native-style")) return;
    var style = document.createElement("style");
    style.id = "growth-os-native-style";
    style.textContent =
      "html.growth-os-native a[href*='stripe.com']," +
      "html.growth-os-native a[href*='billing.scalepoint-ventures.com']," +
      "html.growth-os-native iframe[src*='stripe.com']," +
      "html.growth-os-native [data-native-hide-purchase='true']{display:none!important}" +
      "html.growth-os-native{--growth-os-safe-top:env(safe-area-inset-top,0px);--growth-os-safe-bottom:env(safe-area-inset-bottom,0px)}" +
      "#growth-os-native-banner{position:sticky;top:0;z-index:2147483646;padding:calc(8px + env(safe-area-inset-top,0px)) 12px 8px;background:#111e32;color:#f4f7fb;font:600 13px/1.35 Inter,system-ui,sans-serif;text-align:center}" +
      "#growth-os-native-banner[hidden]{display:none!important}" +
      "#growth-os-native-billing-chip{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147483646;padding:12px 14px;border-radius:12px;background:#111e32;color:#f4f7fb;border:1px solid #469189;font:500 13px/1.4 Inter,system-ui,sans-serif}" +
      "html.growth-os-native a[href*='portal.scalepoint-ventures.com']," +
      "html.growth-os-native [data-spv-hide-login-chrome='true']{display:none!important}" +
      "#spv-native-login-footer{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 12px;margin:20px 12px calc(16px + env(safe-area-inset-bottom,0px));font:500 13px/1.4 Inter,system-ui,sans-serif}" +
      "#spv-native-login-footer[hidden]{display:none!important}" +
      "#spv-native-login-footer a{color:#469189;text-decoration:none;min-height:44px;display:inline-flex;align-items:center}" +
      "#spv-native-login-footer span{color:#8a93a3;display:inline-flex;align-items:center}";
    document.documentElement.appendChild(style);
  }

  function hideSplashSoon() {
    var SplashScreen = plugin("SplashScreen");
    var hidden = false;
    function hide() {
      if (hidden) return;
      hidden = true;
      if (SplashScreen && SplashScreen.hide) {
        SplashScreen.hide({ fadeOutDuration: 120 }).catch(function () {});
      }
    }
    if (document.readyState === "complete" || document.readyState === "interactive") {
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(hide);
      } else {
        hide();
      }
    } else {
      document.addEventListener("DOMContentLoaded", hide, { once: true });
    }
    window.setTimeout(hide, 700);
  }

  function loginLocale() {
    if (window.SPVAppPreferences && window.SPVAppPreferences.detectLocale) {
      return window.SPVAppPreferences.detectLocale();
    }
    return (document.documentElement.lang || navigator.language || "en").toLowerCase().indexOf("de") === 0
      ? "de"
      : "en";
  }

  function isLoginScreen() {
    var path = window.location.pathname || "/";
    if (window.SPVAppPreferences && window.SPVAppPreferences.isLoginPath) {
      return window.SPVAppPreferences.isLoginPath(path);
    }
    var normalized = String(path).toLowerCase().replace(/\/+$/, "") || "/";
    return normalized === "/" || normalized === "/welcome" || /sign-?in|login|auth/.test(normalized);
  }

  function applyNativeLoginFooter() {
    var footer = document.getElementById("spv-native-login-footer");
    if (!isLoginScreen()) {
      if (footer) footer.hidden = true;
      return;
    }
    var lang = loginLocale();
    var labels = lang === "de"
      ? { privacy: "Datenschutz", terms: "AGB", support: "Support" }
      : { privacy: "Privacy", terms: "Terms", support: "Support" };
    var hrefs = lang === "de"
      ? {
          privacy: "https://scalepoint-ventures.com/de/datenschutz",
          terms: "https://scalepoint-ventures.com/de/impressum",
          support: "https://scalepoint-ventures.com/growthos/crm/faq",
        }
      : {
          privacy: "https://scalepoint-ventures.com/en/privacy",
          terms: "https://scalepoint-ventures.com/en/legal-notice",
          support: "https://scalepoint-ventures.com/growthos/crm/faq",
        };

    var chrome = document.querySelectorAll(
      "a[href*='portal.scalepoint-ventures.com'], a[href*='scalepoint-ventures.com/en/privacy'], a[href*='scalepoint-ventures.com/de/datenschutz'], a[href*='scalepoint-ventures.com/en/legal-notice'], a[href*='scalepoint-ventures.com/de/impressum']",
    );
    for (var i = 0; i < chrome.length; i++) {
      var node = chrome[i];
      node.setAttribute("data-spv-hide-login-chrome", "true");
      var parent = node.parentElement;
      if (parent && parent !== document.body && parent.querySelectorAll("a").length <= 4) {
        parent.setAttribute("data-spv-hide-login-chrome", "true");
      }
    }

    if (!footer) {
      footer = document.createElement("nav");
      footer.id = "spv-native-login-footer";
      footer.setAttribute("aria-label", lang === "de" ? "Rechtliches" : "Legal");
      document.documentElement.appendChild(footer);
    }
    footer.hidden = false;
    var markup =
      '<a data-external="true" href="' + hrefs.privacy + '">' + labels.privacy + "</a>" +
      "<span aria-hidden='true'>·</span>" +
      '<a data-external="true" href="' + hrefs.terms + '">' + labels.terms + "</a>" +
      "<span aria-hidden='true'>·</span>" +
      '<a data-external="true" href="' + hrefs.support + '">' + labels.support + "</a>";
    if (footer.getAttribute("data-spv-footer") !== markup) {
      footer.setAttribute("data-spv-footer", markup);
      footer.innerHTML = markup;
    }
  }

  function applyReadableStatusBar() {
    var StatusBar = plugin("StatusBar");
    if (!StatusBar) return;
    if (StatusBar.setStyle) {
      StatusBar.setStyle({ style: "LIGHT" }).catch(function () {});
    }
    if (StatusBar.setBackgroundColor) {
      StatusBar.setBackgroundColor({ color: "#F5F5F0" }).catch(function () {});
    }
    if (StatusBar.setOverlaysWebView) {
      StatusBar.setOverlaysWebView({ overlay: false }).catch(function () {});
    }
  }

  function applyNativeChrome() {
    document.documentElement.classList.add("growth-os-native");
    document.documentElement.setAttribute("data-growth-os-native", "true");
    injectCss();
    hidePurchaseUi(document);
    ensureBillingChip();
    ensureBanner();
    applyReadableStatusBar();
    applyNativeLoginFooter();
    if (window.SPVBottomNav && window.SPVBottomNav.render) {
      window.SPVBottomNav.render();
    }
  }

  function startNativeMode() {
    if (!isNative() || window.__growthOsNativeBridgeStarted) return;
    window.__growthOsNativeBridgeStarted = true;
    hideSplashSoon();
    applyNativeChrome();
    document.addEventListener("click", interceptClicks, true);

    if (window.SPVAppPreferences && window.SPVAppPreferences.start) {
      window.SPVAppPreferences.start().catch(function () {});
    }
    if (window.SPVBottomNav && window.SPVBottomNav.start) {
      window.SPVBottomNav.start();
    }
    if (window.SPVBillingBridge && window.SPVBillingBridge.start) {
      window.SPVBillingBridge.start().catch(function () {});
    }

    var chromeSyncing = false;
    var observer = new MutationObserver(function () {
      if (chromeSyncing) return;
      chromeSyncing = true;
      try {
        hidePurchaseUi(document);
        ensureBillingChip();
        applyNativeLoginFooter();
        if (window.SPVBottomNav && window.SPVBottomNav.render) {
          window.SPVBottomNav.render();
        }
      } finally {
        chromeSyncing = false;
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    var Network = plugin("Network");
    if (Network && Network.getStatus) {
      Network.getStatus().then(function (status) {
        setOffline(!status.connected);
      }).catch(function () {});
    }
    if (Network && Network.addListener) {
      Network.addListener("networkStatusChange", function (status) {
        setOffline(!status.connected);
      });
    } else {
      window.addEventListener("offline", function () { setOffline(true); });
      window.addEventListener("online", function () { setOffline(false); });
    }

    var App = plugin("App");
    if (App && App.addListener) {
      App.addListener("backButton", function (ev) {
        if (window.history.length > 1 && (!ev || ev.canGoBack !== false)) {
          window.history.back();
        } else if (App.minimizeApp) {
          App.minimizeApp();
        }
      });
      App.addListener("appUrlOpen", function (event) {
        try {
          if (window.SPVMobileSso && window.SPVMobileSso.isAuthReturnUrl(event.url)) {
            window.SPVMobileSso.handleAuthReturn(event.url);
            return;
          }
          var incoming = new URL(event.url);
          if (incoming.protocol === "spvcrm:") {
            var path = incoming.pathname || "/";
            var next = "https://crm.scalepoint-ventures.com" + path + incoming.search;
            window.location.href = next;
          }
        } catch (e) {}
      });
    }
  }

  window.SPVNative = window.SPVNative || {};
  window.SPVNative.isAppHost = isAppHost;
  if (window.SPVMobileSso && window.SPVMobileSso.startMobileSso) {
    window.SPVNative.startMobileSso = window.SPVMobileSso.startMobileSso;
  }
  if (window.SPVMobileSso && window.SPVMobileSso.interceptSsoNavigation) {
    window.SPVNative.interceptSsoNavigation = window.SPVMobileSso.interceptSsoNavigation;
  }
  if (window.SPVMobileSso && window.SPVMobileSso.installNavigationHooks) {
    window.SPVMobileSso.installNavigationHooks();
  }
  if (window.SPVInAppReview && window.SPVInAppReview.onPositiveMilestone) {
    window.SPVNative.onPositiveMilestone = window.SPVInAppReview.onPositiveMilestone;
  }
  if (window.SPVBillingBridge && window.SPVBillingBridge.status) {
    window.SPVNative.billingStatus = window.SPVBillingBridge.status;
  }

  window.GrowthOsNative = {
    isNativePlatform: isNative,
    openExternal: openExternal,
    startMobileSso: function (provider, options) {
      if (window.SPVNative && window.SPVNative.startMobileSso) {
        return window.SPVNative.startMobileSso(provider, options);
      }
      return Promise.reject(new Error("Mobile SSO is unavailable"));
    },
    share: function (payload) {
      var Share = plugin("Share");
      var Haptics = plugin("Haptics");
      if (Haptics && Haptics.impact) {
        Haptics.impact({ style: "LIGHT" }).catch(function () {});
      }
      if (Share && Share.share) {
        return Share.share(payload || {
          title: "ScalePoint CRM",
          text: "ScalePoint CRM — pipeline, contacts and the next step for every deal.",
          url: "https://crm.scalepoint-ventures.com",
        });
      }
      return Promise.resolve();
    },
    hidePurchaseUi: hidePurchaseUi,
    isAppHost: isAppHost,
    onPositiveMilestone: function (milestone, options) {
      if (window.SPVInAppReview && window.SPVInAppReview.onPositiveMilestone) {
        return window.SPVInAppReview.onPositiveMilestone(milestone, options);
      }
      return Promise.resolve({ prompted: false, reason: "unavailable" });
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      isAppHost: isAppHost,
    };
  }

  if (typeof document !== "undefined") {
    if (isNative()) hideSplashSoon();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", startNativeMode);
    } else {
      startNativeMode();
    }
  }
})();
