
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

  function isNativeRestorePurchasesControl(el) {
    if (!el) return false;
    var action = el.getAttribute && el.getAttribute("data-spv-account");
    if (action === "restore-purchases") return true;
    if (el.closest && (el.closest("#spv-native-solo-card") || el.closest("#spv-native-account-panel"))) {
      return true;
    }
    var label = ((el.innerText || el.textContent || "") + " " + ((el.getAttribute && el.getAttribute("aria-label")) || "")).trim();
    return /restore purchases|käufe wiederherstellen/i.test(label);
  }

  function hidePurchaseUi(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll("a, button, [role='button']");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (isNativeRestorePurchasesControl(el)) {
        if (el.removeAttribute) el.removeAttribute("data-native-hide-purchase");
        if (el.style && typeof el.style.removeProperty === "function") {
          el.style.removeProperty("display");
        } else if (el.style) {
          el.style.display = "";
        }
        continue;
      }
      var href = el.getAttribute && (el.getAttribute("href") || "");
      var label = ((el.innerText || el.textContent || "") + " " + (el.getAttribute("aria-label") || "")).trim();
      if ((href && isBillingUrl(href)) || PURCHASE_TEXT.test(label)) {
        el.setAttribute("data-native-hide-purchase", "true");
        el.style.setProperty("display", "none", "important");
      }
    }
  }

  function offlineCopy() {
    var lang = loginLocale();
    return lang === "de"
      ? {
          title: "ScalePoint CRM",
          body: "Keine Netzverbindung. Prüfe WLAN oder mobile Daten und versuche es erneut.",
          retry: "Erneut versuchen",
        }
      : {
          title: "ScalePoint CRM",
          body: "No network connection. Check Wi-Fi or mobile data, then try again.",
          retry: "Retry",
        };
  }

  function bannerCopy() {
    return loginLocale() === "de"
      ? "Du bist offline. Verbinde dich erneut, um in ScalePoint CRM weiterzuarbeiten."
      : "You are offline. Reconnect to continue in ScalePoint CRM.";
  }

  function ensureBanner() {
    var banner = document.getElementById("growth-os-native-banner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "growth-os-native-banner";
      banner.hidden = true;
      banner.setAttribute("role", "status");
      document.documentElement.appendChild(banner);
    }
    banner.textContent = bannerCopy();
    return banner;
  }

  function ensureOfflineOverlay() {
    var overlay = document.getElementById("spv-native-offline-overlay");
    if (overlay) {
      if (!overlay.getAttribute("data-spv-offline-bound")) {
        overlay.setAttribute("data-spv-offline-bound", "true");
        overlay.addEventListener("click", function (event) {
          var target = event.target;
          if (!target || (target.id !== "spv-native-offline-retry" && !(target.closest && target.closest("#spv-native-offline-retry")))) return;
          retryCrmWhenOnline();
        });
      }
      return overlay;
    }
    overlay = document.createElement("div");
    overlay.id = "spv-native-offline-overlay";
    overlay.hidden = true;
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "spv-native-offline-title");
    overlay.setAttribute("data-spv-offline-bound", "true");
    document.documentElement.appendChild(overlay);
    overlay.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || target.id !== "spv-native-offline-retry") return;
      retryCrmWhenOnline();
    });
    return overlay;
  }

  function renderOfflineOverlay() {
    var overlay = ensureOfflineOverlay();
    var copy = offlineCopy();
    var lang = loginLocale();
    var markup =
      "<h1 id='spv-native-offline-title'>" + copy.title + "</h1>" +
      "<p>" + copy.body + "</p>" +
      "<button type='button' id='spv-native-offline-retry'>" + copy.retry + "</button>";
    overlay.setAttribute("lang", lang);
    overlay.setAttribute("data-spv-offline-locale", lang);
    if (overlay.getAttribute("data-spv-offline-markup") !== markup) {
      overlay.setAttribute("data-spv-offline-markup", markup);
      overlay.innerHTML = markup;
    }
    var retry = overlay.querySelector ? overlay.querySelector("#spv-native-offline-retry") : document.getElementById("spv-native-offline-retry");
    if (retry && retry.style && typeof retry.style.setProperty === "function") {
      retry.style.setProperty("min-width", "44px", "important");
      retry.style.setProperty("min-height", "44px", "important");
    }
    return overlay;
  }

  function retryCrmWhenOnline() {
    var go = function (online) {
      if (!online) {
        renderOfflineOverlay();
        var overlay = document.getElementById("spv-native-offline-overlay");
        if (overlay) overlay.hidden = false;
        return;
      }
      window.location.href = "https://crm.scalepoint-ventures.com";
    };
    var Network = plugin("Network");
    if (Network && Network.getStatus) {
      Network.getStatus().then(function (status) {
        go(!!(status && status.connected));
      }).catch(function () {
        go(navigator.onLine !== false);
      });
      return;
    }
    go(navigator.onLine !== false);
  }

  function setOffline(offline) {
    ensureBanner();
    var banner = document.getElementById("growth-os-native-banner");
    if (banner) banner.hidden = !offline;
    var overlay = renderOfflineOverlay();
    overlay.hidden = !offline;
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
      chip.textContent = loginLocale() === "de"
        ? "Vom Unternehmensadministrator im Web verwaltet."
        : "Managed by company administrator on the web.";
      document.documentElement.appendChild(chip);
    }
    chip.hidden = false;
    chip.textContent = loginLocale() === "de"
      ? "Vom Unternehmensadministrator im Web verwaltet."
      : "Managed by company administrator on the web.";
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
          window.SPVNative.startMobileSso(hintedProvider, {}).catch(function () {
            if (window.SPVMobileSso && typeof window.SPVMobileSso.showSsoError === "function") {
              window.SPVMobileSso.showSsoError();
            }
          });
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
        chip.textContent = loginLocale() === "de"
          ? "Vom Unternehmensadministrator im Web verwaltet."
          : "Managed by company administrator on the web.";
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
      "#spv-native-offline-overlay{position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:calc(24px + env(safe-area-inset-top,0px)) 24px calc(24px + env(safe-area-inset-bottom,0px));background:#111e32;color:#f4f7fb;text-align:center;font:500 16px/1.45 Inter,system-ui,sans-serif}" +
      "#spv-native-offline-overlay[hidden]{display:none!important}" +
      "#spv-native-offline-overlay button{min-width:44px;min-height:44px;padding:12px 20px;border:0;border-radius:12px;background:#14b8a6;color:#0a1628;font:700 16px/1.2 Inter,system-ui,sans-serif}" +
      "#growth-os-native-billing-chip{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147483646;padding:12px 14px;border-radius:12px;background:#111e32;color:#f4f7fb;border:1px solid #469189;font:500 13px/1.4 Inter,system-ui,sans-serif}" +
      "html.growth-os-native a[href*='portal.scalepoint-ventures.com']:not(#spv-native-login-footer a)," +
      "html.growth-os-native [data-spv-hide-login-chrome='true']:not(#spv-native-login-footer):not(#spv-native-login-footer *):not(#spv-native-login-locale){display:none!important}" +
      "html.growth-os-native.spv-login-screen,html.growth-os-native.spv-login-screen body{max-height:100dvh;overflow-x:hidden}" +
      "html.growth-os-native.spv-login-screen body,html.growth-os-native.spv-login-screen #root{padding-top:calc(52px + env(safe-area-inset-top,0px))!important;padding-bottom:calc(72px + env(safe-area-inset-bottom,0px))!important}" +
      "#spv-native-login-locale{position:fixed;top:calc(8px + env(safe-area-inset-top,0px));right:calc(8px + env(safe-area-inset-right,0px));z-index:2147483646;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;width:44px;height:44px;padding:0;border:1px solid rgba(17,30,50,0.16);border-radius:12px;background:#f5f5f0;color:#111e32;font-size:22px;line-height:1}" +
      "#spv-native-login-locale[hidden]{display:none!important}" +
      "#spv-native-login-footer{position:fixed!important;left:0;right:0;bottom:0;z-index:2147483645;display:flex!important;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 8px;min-height:52px;max-height:72px;margin:0;padding:4px 12px calc(8px + env(safe-area-inset-bottom,0px));background:#f5f5f0;border-top:1px solid rgba(17,30,50,0.12);font:500 13px/1.4 Inter,system-ui,sans-serif;visibility:visible!important;opacity:1!important}" +
      "#spv-native-login-footer[hidden]{display:none!important}" +
      "#spv-native-login-footer a{color:#0f766e;text-decoration:none;min-height:44px;min-width:44px;padding:8px 6px;display:inline-flex;align-items:center;justify-content:center}" +
      "#spv-native-login-footer span{color:#3d4a5c;display:inline-flex;align-items:center}" +
      "html.growth-os-native.spv-login-screen input,html.growth-os-native.spv-login-screen button,html.growth-os-native.spv-login-screen [role='button'],html.growth-os-native.spv-login-screen a{min-height:44px!important}" +
      "html.growth-os-native.spv-login-screen #sign-in-up-password,html.growth-os-native.spv-login-screen #sign-in-up-email,html.growth-os-native.spv-login-screen input[type='password'],html.growth-os-native.spv-login-screen input[type='email']{min-height:44px!important;min-width:44px!important}" +
      "html.growth-os-native.spv-login-screen #reveal-password-button,html.growth-os-native.spv-login-screen [aria-label*='password' i],html.growth-os-native.spv-login-screen [aria-label*='Passwort' i]{min-height:44px!important;min-width:44px!important;width:44px;height:44px}" +
      "html.growth-os-native button,html.growth-os-native a,html.growth-os-native [role='button'],html.growth-os-native [role='tab'],html.growth-os-native [role='menuitem'],html.growth-os-native [role='link'],html.growth-os-native input[type='submit'],html.growth-os-native input[type='button'],html.growth-os-native [class*='Chip'],html.growth-os-native [class*='chip']{min-width:44px!important;min-height:44px!important}" +
      "html.growth-os-native.spv-native-bottom-nav body,html.growth-os-native.spv-native-bottom-nav #root{padding-bottom:calc(82px + env(safe-area-inset-bottom,0px))!important}" +
      "@media (max-width:640px){html.growth-os-native tbody,html.growth-os-native [role='rowgroup']{display:flex;flex-direction:column;gap:10px;padding:8px 12px 16px}html.growth-os-native tr,html.growth-os-native [role='row'],html.growth-os-native div.table-row,html.growth-os-native [data-table-row],html.growth-os-native [data-testid^='row-id-'],html.growth-os-native .record-board-card{display:flex;flex-direction:column;gap:6px;padding:14px;border:1px solid rgba(17,30,50,0.14);border-radius:14px;background:#fff;color:#111e32;overflow:visible}html.growth-os-native td,html.growth-os-native [role='cell'],html.growth-os-native div.table-cell,html.growth-os-native [data-record-table-col]{display:block;width:100%;color:#111e32;white-space:normal;overflow:visible}html.growth-os-native.spv-native-bottom-nav body,html.growth-os-native.spv-native-bottom-nav #root{padding-bottom:calc(104px + env(safe-area-inset-bottom,0px))!important}}";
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
      var stored = window.SPVAppPreferences.detectLocale();
      if (stored === "de" || stored === "en") return stored;
    }
    var htmlLang = (document.documentElement && document.documentElement.lang) || "";
    if (String(htmlLang).toLowerCase().indexOf("de") === 0) return "de";
    if ((navigator.language || "").toLowerCase().indexOf("de") === 0) return "de";
    if (String(htmlLang).toLowerCase().indexOf("en") === 0) return "en";
    return "en";
  }

  function isLoginScreen() {
    var path = window.location.pathname || "/";
    if (window.SPVAppPreferences && window.SPVAppPreferences.isLoginPath) {
      return window.SPVAppPreferences.isLoginPath(path);
    }
    var normalized = String(path).toLowerCase().replace(/\/+$/, "") || "/";
    return normalized === "/" || normalized === "/welcome" || /sign-?in|login|auth/.test(normalized);
  }

  var LEGAL_HREFS = {
    privacy: "https://scalepoint-ventures.com/growthos/legal/privacy",
    terms: "https://scalepoint-ventures.com/growthos/legal/terms",
    support: "https://scalepoint-ventures.com/growthos/crm/faq",
  };

  function isNativeLoginFooterNode(node) {
    if (!node) return false;
    if (node.id === "spv-native-login-footer") return true;
    if (node.closest && node.closest("#spv-native-login-footer")) return true;
    var current = node;
    while (current) {
      if (current.id === "spv-native-login-footer") return true;
      current = current.parentElement;
    }
    return false;
  }

  function hideLegacyLoginChrome() {
    var chrome = document.querySelectorAll(
      "a[href*='portal.scalepoint-ventures.com']," +
        "a[href*='scalepoint-ventures.com/en/privacy']," +
        "a[href*='scalepoint-ventures.com/de/datenschutz']," +
        "a[href*='scalepoint-ventures.com/en/legal-notice']," +
        "a[href*='scalepoint-ventures.com/de/impressum']," +
        "a[href*='scalepoint-ventures.com/growthos/legal/privacy']," +
        "a[href*='scalepoint-ventures.com/growthos/legal/terms']," +
        "a[href*='scalepoint-ventures.com/growthos/crm/faq']",
    );
    for (var i = 0; i < chrome.length; i++) {
      var node = chrome[i];
      if (isNativeLoginFooterNode(node)) continue;
      node.setAttribute("data-spv-hide-login-chrome", "true");
      var parent = node.parentElement;
      if (
        parent &&
        parent !== document.body &&
        parent !== document.documentElement &&
        !isNativeLoginFooterNode(parent) &&
        parent.querySelectorAll("a").length <= 4
      ) {
        parent.setAttribute("data-spv-hide-login-chrome", "true");
      }
    }
  }

  function applyLoginTouchTargets() {
    applyMobileTouchTargets();
  }

  function applyMobileTouchTargets() {
    if (!document.documentElement) return;
    if (isLoginScreen()) {
      document.documentElement.classList.add("spv-login-screen");
    } else {
      document.documentElement.classList.remove("spv-login-screen");
    }
    if (!document.querySelectorAll) return;
    var controls = document.querySelectorAll(
      "input, button, a, [role='button'], [role='tab'], [role='menuitem'], [role='link'], [role='checkbox'], #reveal-password-button, [aria-label*='password' i], [aria-label*='Passwort' i]",
    );
    for (var i = 0; i < controls.length; i++) {
      var el = controls[i];
      if (!el || !el.style) continue;
      el.style.setProperty("min-height", "44px", "important");
      el.style.setProperty("min-width", "44px", "important");
      var label = String((el.getAttribute && (el.getAttribute("aria-label") || el.id)) || "");
      if (
        el.id === "reveal-password-button" ||
        /password|Passwort|👁/.test(label) ||
        (el.textContent && String(el.textContent).indexOf("👁") !== -1)
      ) {
        el.style.setProperty("width", "44px", "important");
        el.style.setProperty("height", "44px", "important");
      }
    }
  }

  function applyLoginLocaleToggle() {
    var button = document.getElementById("spv-native-login-locale");
    if (!isLoginScreen()) {
      if (button) button.hidden = true;
      return { visible: false };
    }
    var lang = loginLocale();
    if (!button) {
      button = document.createElement("button");
      button.id = "spv-native-login-locale";
      button.type = "button";
      button.textContent = "🌐";
      document.documentElement.appendChild(button);
      button.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        var next = loginLocale() === "de" ? "en" : "de";
        var apply = function () {
          applyNativeLoginFooter();
          applyLoginLocaleToggle();
          applyLoginChromeLocalization();
          setOffline(navigator.onLine === false);
        };
        if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.setLocale) {
          window.SPVNativeWorkspace.setLocale(next).then(apply).catch(apply);
        } else if (window.SPVAppPreferences && window.SPVAppPreferences.setLocale) {
          window.SPVAppPreferences.setLocale(next).then(apply).catch(apply);
        } else {
          apply();
        }
      });
    }
    button.hidden = false;
    button.setAttribute("aria-label", lang === "de" ? "Sprache wechseln" : "Switch language");
    button.setAttribute("title", lang === "de" ? "English" : "Deutsch");
    button.style.setProperty("min-width", "44px", "important");
    button.style.setProperty("min-height", "44px", "important");
    button.style.setProperty("width", "44px", "important");
    button.style.setProperty("height", "44px", "important");
    return { visible: true, locale: lang };
  }

  function applyNativeLoginFooter() {
    var footer = document.getElementById("spv-native-login-footer");
    applyLoginTouchTargets();
    if (!isLoginScreen()) {
      if (footer) footer.hidden = true;
      return { visible: false };
    }
    var lang = loginLocale();
    var labels = lang === "de"
      ? { privacy: "Datenschutz", terms: "AGB", support: "Support" }
      : { privacy: "Privacy", terms: "Terms", support: "Support" };

    hideLegacyLoginChrome();

    if (!footer) {
      footer = document.createElement("nav");
      footer.id = "spv-native-login-footer";
      footer.setAttribute("aria-label", lang === "de" ? "Rechtliches" : "Legal");
      document.documentElement.appendChild(footer);
    }
    footer.hidden = false;
    footer.removeAttribute("data-spv-hide-login-chrome");
    var markup =
      '<a data-external="true" href="' + LEGAL_HREFS.privacy + '">' + labels.privacy + "</a>" +
      "<span aria-hidden='true'>·</span>" +
      '<a data-external="true" href="' + LEGAL_HREFS.terms + '">' + labels.terms + "</a>" +
      "<span aria-hidden='true'>·</span>" +
      '<a data-external="true" href="' + LEGAL_HREFS.support + '">' + labels.support + "</a>";
    if (footer.getAttribute("data-spv-footer") !== markup) {
      footer.setAttribute("data-spv-footer", markup);
      footer.innerHTML = markup;
    }
    var footerLinks = footer.querySelectorAll ? footer.querySelectorAll("a") : [];
    for (var i = 0; i < footerLinks.length; i++) {
      footerLinks[i].removeAttribute("data-spv-hide-login-chrome");
    }
    applyLoginChromeLocalization();
    return { visible: true, locale: lang, hrefs: LEGAL_HREFS };
  }

  var LOGIN_COPY = [
    { en: "Welcome to ScalePoint CRM", de: "Willkommen bei ScalePoint CRM" },
    { en: "Welcome", de: "Willkommen" },
    { en: "Welcome back", de: "Willkommen zurück" },
    { en: "Sign in", de: "Anmelden" },
    { en: "Sign in to ScalePoint CRM", de: "Bei ScalePoint CRM anmelden" },
    { en: "Sign in to your workspace", de: "Bei deinem Workspace anmelden" },
    { en: "Continue with Google", de: "Mit Google fortfahren" },
    { en: "Continue with Email", de: "Mit E-Mail fortfahren" },
    { en: "Continue with Apple", de: "Mit Apple fortfahren" },
    { en: "Continue", de: "Weiter" },
    { en: "Email", de: "E-Mail" },
    { en: "Password", de: "Passwort" },
    { en: "Forgot your password?", de: "Passwort vergessen?" },
    { en: "Forgot password?", de: "Passwort vergessen?" },
    { en: "Create an account", de: "Konto erstellen" },
    { en: "Don't have an account?", de: "Noch kein Konto?" },
    { en: "Already have an account?", de: "Bereits ein Konto?" },
    { en: "Or", de: "Oder" },
  ];

  function loginCopyTarget(text, lang) {
    var raw = String(text || "").replace(/\s+/g, " ").trim();
    if (!raw) return "";
    for (var i = 0; i < LOGIN_COPY.length; i++) {
      var pair = LOGIN_COPY[i];
      if (raw === pair.en || raw === pair.de) {
        return lang === "de" ? pair.de : pair.en;
      }
    }
    return "";
  }

  function rewriteLoginNodeText(node, lang) {
    if (!node) return 0;
    var changed = 0;
    var value = "";
    if (node.nodeType === 3) {
      value = loginCopyTarget(node.nodeValue, lang);
      if (value && node.nodeValue !== value) {
        node.nodeValue = value;
        changed += 1;
      }
      return changed;
    }
    if (node.getAttribute) {
      var aria = node.getAttribute("aria-label");
      var ariaNext = loginCopyTarget(aria, lang);
      if (ariaNext && aria !== ariaNext) {
        node.setAttribute("aria-label", ariaNext);
        changed += 1;
      }
      var placeholder = node.getAttribute("placeholder");
      var placeholderNext = loginCopyTarget(placeholder, lang);
      if (placeholderNext && placeholder !== placeholderNext) {
        node.setAttribute("placeholder", placeholderNext);
        changed += 1;
      }
    }
    var children = node.childNodes && node.childNodes.length ? node.childNodes : node.children || [];
    if (children.length) {
      for (var i = 0; i < children.length; i++) {
        changed += rewriteLoginNodeText(children[i], lang);
      }
      return changed;
    }
    var label = loginCopyTarget(node.innerText || node.textContent, lang);
    if (label && (node.innerText || node.textContent) !== label && node.childNodes && node.childNodes.length === 0) {
      node.textContent = label;
      changed += 1;
    } else if (label && String(node.textContent || "").trim() !== label && (!node.children || node.children.length === 0)) {
      node.textContent = label;
      changed += 1;
    }
    return changed;
  }

  function applyLoginChromeLocalization() {
    if (!isLoginScreen() || !document.body) {
      return { applied: false, locale: loginLocale(), changed: 0 };
    }
    var lang = loginLocale();
    if (document.documentElement) {
      document.documentElement.lang = lang;
      document.documentElement.setAttribute("data-spv-login-locale", lang);
    }
    var changed = rewriteLoginNodeText(document.body, lang);
    var headings = document.querySelectorAll ? document.querySelectorAll("h1, h2, button, a, label, span, p") : [];
    for (var i = 0; i < headings.length; i++) {
      var node = headings[i];
      if (!node || (node.closest && (node.closest("#spv-native-login-footer") || node.closest("#spv-native-login-locale")))) {
        continue;
      }
      var next = loginCopyTarget(node.innerText || node.textContent, lang);
      if (!next) continue;
      if (node.children && node.children.length) {
        rewriteLoginNodeText(node, lang);
        changed += 1;
        continue;
      }
      if (String(node.textContent || "").trim() !== next) {
        node.textContent = next;
        changed += 1;
      }
    }
    return { applied: true, locale: lang, changed: changed };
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
    applyLoginLocaleToggle();
    applyLoginChromeLocalization();
    applyMobileTouchTargets();
    if (navigator.onLine === false) setOffline(true);
    if (window.SPVBottomNav && window.SPVBottomNav.render) {
      window.SPVBottomNav.render();
    }
    if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.sync) {
      window.SPVNativeWorkspace.sync();
    }
  }

  function startNativeMode() {
    if (!isNative() || window.__growthOsNativeBridgeStarted) return;
    window.__growthOsNativeBridgeStarted = true;
    hideSplashSoon();
    applyNativeChrome();
    document.addEventListener("click", interceptClicks, true);

    if (window.SPVAppPreferences && window.SPVAppPreferences.start) {
      window.SPVAppPreferences.start().then(function () {
        applyNativeLoginFooter();
        applyLoginLocaleToggle();
        applyLoginChromeLocalization();
        ensureBanner();
        if (navigator.onLine === false) setOffline(true);
        else renderOfflineOverlay();
      }).catch(function () {});
    }
    window.addEventListener("spv:locale-changed", function () {
      applyNativeLoginFooter();
      applyLoginLocaleToggle();
      applyLoginChromeLocalization();
      ensureBanner();
      renderOfflineOverlay();
      if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.sync) {
        window.SPVNativeWorkspace.sync();
      }
    });
    if (window.SPVBottomNav && window.SPVBottomNav.start) {
      window.SPVBottomNav.start();
    }
    if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.start) {
      window.SPVNativeWorkspace.start();
    }
    if (window.SPVInAppReview && window.SPVInAppReview.observePositiveMilestones) {
      window.SPVInAppReview.observePositiveMilestones();
    }
    if (window.SPVBillingBridge && window.SPVBillingBridge.start) {
      window.SPVBillingBridge.start()
        .then(function () {
          return window.SPVBillingBridge.refresh ? window.SPVBillingBridge.refresh() : null;
        })
        .then(function () {
          if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.renderAccountPanel) {
            window.SPVNativeWorkspace.renderAccountPanel();
          }
        })
        .catch(function () {});
    }

    var chromeSyncing = false;
    var observer = new MutationObserver(function () {
      if (chromeSyncing) return;
      chromeSyncing = true;
      try {
        hidePurchaseUi(document);
        ensureBillingChip();
        applyNativeLoginFooter();
        applyLoginLocaleToggle();
        applyLoginChromeLocalization();
        applyMobileTouchTargets();
        if (navigator.onLine === false) {
          renderOfflineOverlay();
        }
        if (window.SPVBottomNav && window.SPVBottomNav.render) {
          window.SPVBottomNav.render();
        }
        if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.sync) {
          window.SPVNativeWorkspace.sync();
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
    }
    window.addEventListener("offline", function () { setOffline(true); });
    window.addEventListener("online", function () { setOffline(false); });
    if (navigator.onLine === false) setOffline(true);

    var App = plugin("App");
    if (App && App.addListener) {
      App.addListener("backButton", function (ev) {
        if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.handleBackButton) {
          if (window.SPVNativeWorkspace.handleBackButton()) return;
        }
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
  window.SPVNative.applyNativeLoginFooter = applyNativeLoginFooter;
  window.SPVNative.applyLoginLocaleToggle = applyLoginLocaleToggle;
  window.SPVNative.applyLoginChromeLocalization = applyLoginChromeLocalization;
  window.SPVNative.setOffline = setOffline;
  window.SPVNative.loginLocale = loginLocale;
  window.SPVNative.renderOfflineOverlay = renderOfflineOverlay;
  window.SPVNative.retryCrmWhenOnline = retryCrmWhenOnline;
  window.SPVNative.isLoginScreen = isLoginScreen;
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
    clearSessionCookies: function () {
      if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.clearNativeSession) {
        return window.SPVNativeWorkspace.clearNativeSession();
      }
      if (window.SPVNative && window.SPVNative.clearSessionCookies) {
        return window.SPVNative.clearSessionCookies();
      }
      return Promise.resolve({ ok: false, reason: "unavailable" });
    },
    signOutNative: function () {
      if (window.SPVNativeWorkspace && window.SPVNativeWorkspace.signOut) {
        return window.SPVNativeWorkspace.signOut();
      }
      if (window.SPVNative && window.SPVNative.signOut) {
        return window.SPVNative.signOut();
      }
      return Promise.resolve({ ok: false, reason: "unavailable" });
    },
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
      isLoginScreen: isLoginScreen,
      applyNativeLoginFooter: applyNativeLoginFooter,
      applyLoginLocaleToggle: applyLoginLocaleToggle,
      applyLoginChromeLocalization: applyLoginChromeLocalization,
      setOffline: setOffline,
      loginLocale: loginLocale,
      renderOfflineOverlay: renderOfflineOverlay,
      hideLegacyLoginChrome: hideLegacyLoginChrome,
      LEGAL_HREFS: LEGAL_HREFS,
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
