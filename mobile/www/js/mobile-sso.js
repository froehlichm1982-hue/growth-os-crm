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

  var activeNonce = null;
  var redeemInFlight = false;
  var started = false;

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

  function ssoProviderFromUrl(rawUrl) {
    try {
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
      return Promise.reject(new Error("Unsupported SSO provider"));
    }
    if (!isNative() && !opts.allowNonNative) {
      return Promise.reject(new Error("Mobile SSO requires the native app"));
    }

    var nonce = generateNonce();
    activeNonce = nonce;
    var tenant = opts.tenant ? String(opts.tenant) : "";
    var startUrl = buildStartUrl(normalized, nonce, tenant);
    return openSystemBrowser(startUrl).catch(function (err) {
      consumeNonce();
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
    startMobileSso(provider, { tenant: tenantFromUrl(rawUrl) }).catch(function () {});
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

  function start() {
    if (started || !isNative()) return;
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
    tenantFromUrl: tenantFromUrl,
    buildStartUrl: buildStartUrl,
    startMobileSso: startMobileSso,
    handleAuthReturn: handleAuthReturn,
    interceptSsoNavigation: interceptSsoNavigation,
    consumeNonce: consumeNonce,
    peekNonce: peekNonce,
    resetForTests: resetForTests,
    start: start,
  };

  root.SPVMobileSso = api;
  root.SPVNative = root.SPVNative || {};
  root.SPVNative.startMobileSso = startMobileSso;
  root.SPVNative.handleMobileSsoReturn = handleAuthReturn;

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
