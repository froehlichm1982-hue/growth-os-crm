(function (root) {
  var AUTH_ORIGIN = "https://crm.scalepoint-ventures.com";
  var AUTH_HOST = "crm.scalepoint-ventures.com";
  var AUTH_HOST_SUFFIX = ".crm.scalepoint-ventures.com";
  var START_PATH = "/api/auth/start";
  var REDEEM_URL = AUTH_ORIGIN + "/api/sso/mobile-redeem";
  var RETURN_PATH = "/mobile/auth-return";
  var CUSTOM_SCHEME = "spvcrm:";
  var CUSTOM_HOST = "auth-return";
  var ALLOWED_PROVIDERS = { google: true, apple: true };
  var MIN_CODE_LENGTH = 32;
  var NONCE_BYTES = 32;
  var SSO_RESTART_GUARD_MS = 1500;

  var activeNonce = null;
  var redeemInFlight = false;
  var started = false;
  var hooksInstalled = false;
  var lastSsoStartAt = 0;
  var originalOpen = null;
  var ssoErrorTimer = null;
  var SSO_ERROR_ID = "spv-native-sso-error";
  var SSO_ERROR_STYLE_ID = "spv-native-sso-error-style";

  function cap() {
    return root.Capacitor;
  }

  function plugin(name) {
    var c = cap();
    return c && c.Plugins ? c.Plugins[name] : null;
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

  function bytesToBase64Url(bytes) {
    var binary = "";
    for (var i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    var base64 = root.btoa(binary);
    return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function generateNonce() {
    var cryptoObj = root.crypto;
    if (!cryptoObj || typeof cryptoObj.getRandomValues !== "function") {
      throw new Error("Secure random generator is unavailable");
    }
    var bytes = new Uint8Array(NONCE_BYTES);
    cryptoObj.getRandomValues(bytes);
    return bytesToBase64Url(bytes);
  }

  function hostnameOf(url) {
    try {
      return new URL(url, AUTH_ORIGIN).hostname.toLowerCase();
    } catch (e) {
      return "";
    }
  }

  function isAllowedAppHost(host) {
    if (!host) return false;
    var normalized = String(host).toLowerCase();
    if (normalized === AUTH_HOST) return true;
    if (normalized.charAt(0) === ".") return false;
    return normalized.length > AUTH_HOST_SUFFIX.length &&
      normalized.slice(-AUTH_HOST_SUFFIX.length) === AUTH_HOST_SUFFIX;
  }

  function isSafeRedirectUrl(value) {
    if (!value || typeof value !== "string") return false;
    var trimmed = value.trim();
    if (!trimmed) return false;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) === false && trimmed.charAt(0) !== "/") {
      return false;
    }
    try {
      var parsed = new URL(trimmed, AUTH_ORIGIN);
      if (parsed.protocol !== "https:") return false;
      if (parsed.username || parsed.password) return false;
      return isAllowedAppHost(parsed.hostname);
    } catch (e) {
      return false;
    }
  }

  function resolveSafeRedirect(payload) {
    var data = payload && typeof payload === "object" ? payload : {};
    var redirectUrl = typeof data.redirectUrl === "string" ? data.redirectUrl.trim() : "";
    var redirectPath = typeof data.redirectPath === "string" ? data.redirectPath.trim() : "";

    if (redirectUrl) {
      if (!isSafeRedirectUrl(redirectUrl)) return null;
      return new URL(redirectUrl, AUTH_ORIGIN).href;
    }

    if (redirectPath) {
      if (redirectPath.charAt(0) !== "/" || redirectPath.indexOf("//") === 0) return null;
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(redirectPath)) return null;
      var fromPath = AUTH_ORIGIN + redirectPath;
      if (!isSafeRedirectUrl(fromPath)) return null;
      return new URL(fromPath).href;
    }

    return AUTH_ORIGIN + "/";
  }

  function parseAuthReturnUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") return null;
    var parsed;
    try {
      parsed = new URL(rawUrl);
    } catch (e) {
      return null;
    }

    var code = parsed.searchParams.get("code") || "";
    var isHttpsReturn =
      parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase() === AUTH_HOST &&
      (parsed.pathname === RETURN_PATH || parsed.pathname === RETURN_PATH + "/");
    var customHost = (parsed.hostname || parsed.host || "").toLowerCase();
    var customPath = (parsed.pathname || "").replace(/\/+$/, "");
    var isCustomReturn =
      parsed.protocol === CUSTOM_SCHEME &&
      (customHost === CUSTOM_HOST || customPath === "/" + CUSTOM_HOST || customPath === CUSTOM_HOST);

    if (!isHttpsReturn && !isCustomReturn) return null;
    return {
      code: code,
      url: parsed.href,
      source: isHttpsReturn ? "universal-link" : "custom-scheme",
    };
  }

  function isAuthReturnUrl(rawUrl) {
    return parseAuthReturnUrl(rawUrl) !== null;
  }

  function oauthProviderFromUrl(rawUrl) {
    try {
      var parsed = new URL(rawUrl, AUTH_ORIGIN);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
      var host = parsed.hostname.toLowerCase();
      if (host === "accounts.google.com") return "google";
      if (host === "appleid.apple.com") return "apple";
      return null;
    } catch (e) {
      return null;
    }
  }

  function isGoogleOauthUrl(rawUrl) {
    return oauthProviderFromUrl(rawUrl) === "google";
  }

  function ssoProviderFromUrl(rawUrl) {
    try {
      var oauthProvider = oauthProviderFromUrl(rawUrl);
      if (oauthProvider) return oauthProvider;
      var parsed = new URL(rawUrl, AUTH_ORIGIN);
      var host = parsed.hostname.toLowerCase();
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
      if (host && !isAllowedAppHost(host) && host !== "") return null;
      var path = parsed.pathname.replace(/\/+$/, "") || "/";
      if (path === "/auth/google") return "google";
      if (path === "/auth/apple") return "apple";
      return null;
    } catch (e) {
      return null;
    }
  }

  function isSsoStartUrl(rawUrl) {
    return ssoProviderFromUrl(rawUrl) !== null;
  }

  function tenantFromUrl(rawUrl) {
    try {
      var parsed = new URL(rawUrl, AUTH_ORIGIN);
      return parsed.searchParams.get("tenant") || parsed.searchParams.get("workspace") || "";
    } catch (e) {
      return "";
    }
  }

  function buildStartUrl(provider, nonce, tenant) {
    var url = new URL(START_PATH, AUTH_ORIGIN);
    url.searchParams.set("provider", provider);
    url.searchParams.set("client", "mobile");
    url.searchParams.set("nonce", nonce);
    if (tenant) url.searchParams.set("tenant", tenant);
    return url.href;
  }

  function consumeNonce() {
    var nonce = activeNonce;
    activeNonce = null;
    return nonce;
  }

  function peekNonce() {
    return activeNonce;
  }

  function resetForTests() {
    activeNonce = null;
    redeemInFlight = false;
    started = false;
    lastSsoStartAt = 0;
    hideSsoError();
  }

  function ssoLocale() {
    try {
      if (root.SPVNative && typeof root.SPVNative.loginLocale === "function") {
        var nativeLang = root.SPVNative.loginLocale();
        if (nativeLang === "de" || nativeLang === "en") return nativeLang;
      }
    } catch (e) {}
    try {
      var htmlLang =
        (root.document && root.document.documentElement && root.document.documentElement.lang) || "";
      if (String(htmlLang).toLowerCase().indexOf("de") === 0) return "de";
    } catch (e2) {}
    try {
      if (String((root.navigator && root.navigator.language) || "").toLowerCase().indexOf("de") === 0) {
        return "de";
      }
    } catch (e3) {}
    return "en";
  }

  function ssoErrorCopy() {
    return ssoLocale() === "de"
      ? {
          message: "Anmeldung konnte nicht gestartet werden. Bitte versuche es erneut.",
          close: "Schließen",
        }
      : {
          message: "Sign-in could not start. Please try again.",
          close: "Close",
        };
  }

  function ensureSsoErrorStyle() {
    var doc = root.document;
    if (!doc || typeof doc.createElement !== "function") return;
    if (doc.getElementById && doc.getElementById(SSO_ERROR_STYLE_ID)) return;
    var style = doc.createElement("style");
    style.id = SSO_ERROR_STYLE_ID;
    style.textContent =
      "#" +
      SSO_ERROR_ID +
      "{position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:2147483647;display:flex;align-items:center;gap:12px;padding:12px 12px 12px 16px;border-radius:12px;background:#111e32;color:#f4f7fb;border:1px solid #f4f7fb;font:600 15px/1.4 Inter,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.28)}" +
      "#" +
      SSO_ERROR_ID +
      "[hidden]{display:none!important}" +
      "#" +
      SSO_ERROR_ID +
      " p{margin:0;flex:1;color:#f4f7fb}" +
      "#" +
      SSO_ERROR_ID +
      " button{min-width:44px;min-height:44px;padding:10px 12px;border:0;border-radius:10px;background:#f4f7fb;color:#111e32;font:700 14px/1.2 Inter,system-ui,sans-serif}";
    var mount = doc.head || doc.documentElement;
    if (mount && typeof mount.appendChild === "function") mount.appendChild(style);
  }

  function hideSsoError() {
    var doc = root.document;
    if (ssoErrorTimer && typeof root.clearTimeout === "function") {
      root.clearTimeout(ssoErrorTimer);
      ssoErrorTimer = null;
    }
    if (!doc || typeof doc.getElementById !== "function") return;
    var banner = doc.getElementById(SSO_ERROR_ID);
    if (banner) banner.hidden = true;
  }

  function showSsoError() {
    var doc = root.document;
    if (!doc || typeof doc.createElement !== "function") return { visible: false };
    ensureSsoErrorStyle();
    var copy = ssoErrorCopy();
    var banner = doc.getElementById ? doc.getElementById(SSO_ERROR_ID) : null;
    if (!banner) {
      banner = doc.createElement("div");
      banner.id = SSO_ERROR_ID;
      if (typeof banner.setAttribute === "function") {
        banner.setAttribute("role", "alert");
        banner.setAttribute("aria-live", "assertive");
      }
      var text = doc.createElement("p");
      if (typeof text.setAttribute === "function") {
        text.setAttribute("data-spv-sso-error-text", "true");
      }
      var close = doc.createElement("button");
      close.type = "button";
      if (typeof close.setAttribute === "function") {
        close.setAttribute("data-spv-sso-error-close", "true");
      }
      if (typeof close.addEventListener === "function") {
        close.addEventListener("click", function () {
          hideSsoError();
        });
      }
      banner.appendChild(text);
      banner.appendChild(close);
      var mount = doc.body || doc.documentElement;
      if (mount && typeof mount.appendChild === "function") mount.appendChild(banner);
    }
    var textNode =
      banner.querySelector && banner.querySelector("[data-spv-sso-error-text]");
    var closeBtn =
      banner.querySelector && banner.querySelector("[data-spv-sso-error-close]");
    if (!textNode && banner.children && banner.children[0]) textNode = banner.children[0];
    if (!closeBtn && banner.children && banner.children[1]) closeBtn = banner.children[1];
    if (textNode) textNode.textContent = copy.message;
    if (closeBtn) {
      closeBtn.textContent = copy.close;
      if (typeof closeBtn.setAttribute === "function") {
        closeBtn.setAttribute("aria-label", copy.close);
        closeBtn.setAttribute("type", "button");
      }
    }
    banner.hidden = false;
    if (typeof root.setTimeout === "function") {
      if (ssoErrorTimer && typeof root.clearTimeout === "function") {
        root.clearTimeout(ssoErrorTimer);
      }
      ssoErrorTimer = root.setTimeout(function () {
        hideSsoError();
      }, 8000);
    }
    return { visible: true, locale: ssoLocale(), message: copy.message };
  }

  function reportSsoFailure() {
    showSsoError();
  }

  function closeBrowser() {
    var Browser = plugin("Browser");
    if (Browser && typeof Browser.close === "function") {
      return Promise.resolve(Browser.close()).catch(function () {});
    }
    return Promise.resolve();
  }

  function openSystemBrowser(url) {
    var Browser = plugin("Browser");
    if (Browser && typeof Browser.open === "function") {
      return Promise.resolve(
        Browser.open({
          url: url,
          presentationStyle: "fullscreen",
          toolbarColor: "#111E32",
        }),
      );
    }
    return Promise.reject(new Error("System browser is unavailable"));
  }

  function navigateWebView(target) {
    if (!isSafeRedirectUrl(target)) return false;
    root.location.href = target;
    return true;
  }

  function redeemCode(code, nonce) {
    return root.fetch(REDEEM_URL, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code, nonce: nonce }),
    }).then(function (response) {
      return response.json().catch(function () {
        return {};
      }).then(function (payload) {
        return { ok: response.ok, status: response.status, payload: payload || {} };
      });
    });
  }

  function startMobileSso(provider, options) {
    var opts = options || {};
    var normalized = String(provider || "").toLowerCase();
    if (!ALLOWED_PROVIDERS[normalized]) {
      reportSsoFailure();
      return Promise.reject(new Error("Unsupported SSO provider"));
    }
    if (!isNative() && !opts.allowNonNative) {
      reportSsoFailure();
      return Promise.reject(new Error("Mobile SSO requires the native app"));
    }

    var now = Date.now();
    if (activeNonce && now - lastSsoStartAt < SSO_RESTART_GUARD_MS) {
      return Promise.resolve();
    }

    var nonce;
    try {
      nonce = generateNonce();
    } catch (err) {
      reportSsoFailure();
      return Promise.reject(err);
    }
    activeNonce = nonce;
    lastSsoStartAt = now;
    var tenant = opts.tenant ? String(opts.tenant) : "";
    var startUrl = buildStartUrl(normalized, nonce, tenant);
    return openSystemBrowser(startUrl).catch(function (err) {
      consumeNonce();
      lastSsoStartAt = 0;
      reportSsoFailure();
      throw err;
    });
  }

  function handleAuthReturn(rawUrl) {
    var parsed = parseAuthReturnUrl(rawUrl);
    if (!parsed) return Promise.resolve({ handled: false });

    var code = parsed.code || "";
    var nonce = peekNonce();
    if (!nonce || code.length < MIN_CODE_LENGTH) {
      return closeBrowser().then(function () {
        return { handled: true, ok: false, reason: !nonce ? "missing-nonce" : "invalid-code" };
      });
    }

    if (redeemInFlight) {
      return Promise.resolve({ handled: true, ok: false, reason: "in-flight" });
    }

    redeemInFlight = true;
    var consumed = consumeNonce();
    return closeBrowser()
      .then(function () {
        return redeemCode(code, consumed);
      })
      .then(function (result) {
        redeemInFlight = false;
        if (!result.ok) {
          return { handled: true, ok: false, reason: "redeem-failed", status: result.status };
        }
        var next = resolveSafeRedirect(result.payload);
        if (!next) {
          return { handled: true, ok: false, reason: "blocked-redirect" };
        }
        navigateWebView(next);
        return { handled: true, ok: true, redirect: next };
      })
      .catch(function () {
        redeemInFlight = false;
        return { handled: true, ok: false, reason: "redeem-error" };
      });
  }

  function interceptSsoNavigation(rawUrl) {
    if (!isNative()) return false;
    var provider = ssoProviderFromUrl(rawUrl);
    if (!provider) return false;
    startMobileSso(provider, { tenant: tenantFromUrl(rawUrl) }).catch(function () {
      reportSsoFailure();
    });
    return true;
  }

  function maybeStartFromLocation() {
    try {
      var href = root.location && root.location.href;
      if (!interceptSsoNavigation(href)) return;
      if (root.history && typeof root.history.replaceState === "function") {
        root.history.replaceState({}, "", AUTH_ORIGIN + "/");
      }
    } catch (e) {}
  }

  function interceptWindowOpen(url, target, features) {
    if (url && interceptSsoNavigation(String(url))) {
      return null;
    }
    if (typeof originalOpen === "function") {
      return originalOpen.call(root, url, target, features);
    }
    return null;
  }

  function patchLocationMethod(name) {
    try {
      var loc = root.location;
      if (!loc || typeof loc[name] !== "function") return;
      var original = loc[name].bind(loc);
      loc[name] = function (url) {
        if (interceptSsoNavigation(String(url))) return;
        return original(url);
      };
    } catch (e) {}
  }

  function patchLocationHref() {
    try {
      var proto = root.Location && root.Location.prototype;
      var desc = proto && Object.getOwnPropertyDescriptor(proto, "href");
      if (!desc || typeof desc.set !== "function" || desc.configurable === false) return;
      Object.defineProperty(proto, "href", {
        configurable: true,
        enumerable: desc.enumerable,
        get: desc.get,
        set: function (value) {
          if (interceptSsoNavigation(String(value))) return;
          return desc.set.call(this, value);
        },
      });
    } catch (e) {}
  }

  function onSsoClick(event) {
    if (!isNative() || !event || !event.target || !event.target.closest) return;
    var control = event.target.closest(
      "a, button, [role='button'], [role='link'], [data-provider], [onclick]",
    );
    if (!control) return;
    var href =
      control.href ||
      (control.getAttribute && (control.getAttribute("href") || control.getAttribute("data-href"))) ||
      "";
    if (href && interceptSsoNavigation(href)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    var hint = (
      ((control.getAttribute && control.getAttribute("data-provider")) || "") +
      " " +
      ((control.getAttribute && control.getAttribute("aria-label")) || "") +
      " " +
      (control.innerText || control.textContent || "")
    ).toLowerCase();
    var provider = /\bapple\b/.test(hint) ? "apple" : /\bgoogle\b/.test(hint) ? "google" : "";
    if (!provider) return;
    event.preventDefault();
    event.stopPropagation();
    startMobileSso(provider, {}).catch(function () {
      reportSsoFailure();
    });
  }

  function installNavigationHooks() {
    if (hooksInstalled) return;
    hooksInstalled = true;

    if (typeof root.open === "function") {
      originalOpen = root.open.bind(root);
      root.open = interceptWindowOpen;
    } else {
      root.open = interceptWindowOpen;
    }

    patchLocationMethod("assign");
    patchLocationMethod("replace");
    patchLocationHref();

    if (root.document && typeof root.document.addEventListener === "function") {
      root.document.addEventListener("click", onSsoClick, true);
    }
  }

  function start() {
    if (!isNative()) return;
    installNavigationHooks();
    if (started) return;
    started = true;

    var App = plugin("App");
    if (App && typeof App.addListener === "function") {
      App.addListener("appUrlOpen", function (event) {
        if (event && event.url) handleAuthReturn(event.url);
      });
    }

    maybeStartFromLocation();
  }

  var api = {
    AUTH_ORIGIN: AUTH_ORIGIN,
    REDEEM_URL: REDEEM_URL,
    generateNonce: generateNonce,
    parseAuthReturnUrl: parseAuthReturnUrl,
    isAuthReturnUrl: isAuthReturnUrl,
    isAllowedAppHost: isAllowedAppHost,
    isSafeRedirectUrl: isSafeRedirectUrl,
    resolveSafeRedirect: resolveSafeRedirect,
    ssoProviderFromUrl: ssoProviderFromUrl,
    isSsoStartUrl: isSsoStartUrl,
    isGoogleOauthUrl: isGoogleOauthUrl,
    oauthProviderFromUrl: oauthProviderFromUrl,
    tenantFromUrl: tenantFromUrl,
    buildStartUrl: buildStartUrl,
    startMobileSso: startMobileSso,
    showSsoError: showSsoError,
    hideSsoError: hideSsoError,
    handleAuthReturn: handleAuthReturn,
    interceptSsoNavigation: interceptSsoNavigation,
    installNavigationHooks: installNavigationHooks,
    consumeNonce: consumeNonce,
    peekNonce: peekNonce,
    resetForTests: resetForTests,
    start: start,
  };

  root.SPVMobileSso = api;
  root.SPVNative = root.SPVNative || {};
  root.SPVNative.startMobileSso = startMobileSso;
  root.SPVNative.handleMobileSsoReturn = handleAuthReturn;
  root.SPVNative.interceptSsoNavigation = interceptSsoNavigation;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (isNative()) {
    installNavigationHooks();
  }

  if (root.document) {
    if (root.document.readyState === "loading") {
      root.document.addEventListener("DOMContentLoaded", start);
    } else {
      start();
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
