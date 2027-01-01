(function (root) {
  var WORKSPACE_KEY = "spv.lastWorkspaceSubdomain";
  var LOCALE_KEY = "spv.locale";
  var LOGGED_OUT_KEY = "spv.loggedOut";
  var AUTH_HOST = "crm.scalepoint-ventures.com";
  var AUTH_HOST_SUFFIX = ".crm.scalepoint-ventures.com";
  var AUTH_ORIGIN = "https://crm.scalepoint-ventures.com";
  var SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  var started = false;
  var restored = false;
  var memoryStore = {};
  var cachedLocale = "";
  var startPromise = null;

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

  function hostnameOf(url) {
    try {
      return new URL(url, AUTH_ORIGIN).hostname.toLowerCase();
    } catch (e) {
      return "";
    }
  }

  function normalizeLocale(value) {
    var raw = String(value || "")
      .trim()
      .toLowerCase();
    if (!raw) return "";
    if (raw.indexOf("de") === 0) return "de";
    if (raw.indexOf("en") === 0) return "en";
    return raw.slice(0, 2);
  }

  function readLocalLocale() {
    try {
      if (root.localStorage && root.localStorage.getItem) {
        return root.localStorage.getItem(LOCALE_KEY) || root.localStorage.getItem("locale") || "";
      }
    } catch (e) {}
    return "";
  }

  function detectLocale() {
    var stored = normalizeLocale(cachedLocale || readMemory(LOCALE_KEY) || readLocalLocale() || "");
    if (stored === "de" || stored === "en") return stored;
    try {
      var htmlLang = root.document && root.document.documentElement
        ? root.document.documentElement.lang
        : "";
      var fromHtml = normalizeLocale(htmlLang);
      if (fromHtml === "de" || fromHtml === "en") return fromHtml;
    } catch (e) {}
    try {
      return normalizeLocale((root.navigator && root.navigator.language) || "en") || "en";
    } catch (e2) {
      return "en";
    }
  }

  function workspaceFromHost(host) {
    var normalized = String(host || "").toLowerCase();
    if (!normalized || normalized === AUTH_HOST) return "";
    if (normalized.length <= AUTH_HOST_SUFFIX.length) return "";
    if (normalized.slice(-AUTH_HOST_SUFFIX.length) !== AUTH_HOST_SUFFIX) return "";
    var subdomain = normalized.slice(0, -AUTH_HOST_SUFFIX.length);
    if (!SUBDOMAIN_RE.test(subdomain)) return "";
    if (subdomain === "www" || subdomain === "api") return "";
    return subdomain;
  }

  function workspaceFromUrl(url) {
    return workspaceFromHost(hostnameOf(url));
  }

  function workspaceUrl(subdomain) {
    var clean = String(subdomain || "").toLowerCase();
    if (!SUBDOMAIN_RE.test(clean)) return "";
    return "https://" + clean + AUTH_HOST_SUFFIX + "/objects/opportunities";
  }

  function isAuthReturnUrl(url) {
    try {
      if (root.SPVMobileSso && root.SPVMobileSso.isAuthReturnUrl) {
        return root.SPVMobileSso.isAuthReturnUrl(url);
      }
    } catch (e) {}
    try {
      var parsed = new URL(url, AUTH_ORIGIN);
      if (parsed.protocol === "spvcrm:" && (parsed.hostname === "auth-return" || parsed.pathname.indexOf("auth-return") !== -1)) {
        return true;
      }
      if (parsed.protocol === "https:" && parsed.pathname.replace(/\/+$/, "") === "/verify") {
        var host = String(parsed.hostname || "").toLowerCase();
        if (host === AUTH_HOST || (host.length > AUTH_HOST_SUFFIX.length && host.slice(-AUTH_HOST_SUFFIX.length) === AUTH_HOST_SUFFIX)) {
          return true;
        }
      }
      return parsed.hostname === AUTH_HOST && parsed.pathname.indexOf("/mobile/auth-return") === 0;
    } catch (e2) {
      return false;
    }
  }

  function isLoginPath(pathname) {
    var path = String(pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
    if (path === "/" || path === "/welcome") return true;
    return /sign-?in|sign-?up|login|\/auth|verify|invite|reset-password|onboarding/.test(path);
  }

  function readMemory(key) {
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }

  function writeMemory(key, value) {
    memoryStore[key] = value;
  }

  function readStored(key) {
    var Preferences = plugin("Preferences");
    if (Preferences && typeof Preferences.get === "function") {
      return Promise.resolve(Preferences.get({ key: key }))
        .then(function (result) {
          return result && result.value != null ? String(result.value) : readMemory(key);
        })
        .catch(function () {
          return readMemory(key);
        });
    }
    return Promise.resolve(readMemory(key));
  }

  function writeStored(key, value) {
    writeMemory(key, String(value));
    var Preferences = plugin("Preferences");
    if (Preferences && typeof Preferences.set === "function") {
      return Promise.resolve(Preferences.set({ key: key, value: String(value) })).catch(function () {});
    }
    return Promise.resolve();
  }

  function persistWorkspace(subdomain) {
    var clean = String(subdomain || "").toLowerCase();
    if (!SUBDOMAIN_RE.test(clean)) return Promise.resolve("");
    if (root.__SPV_SIGNING_OUT) return Promise.resolve("");
    return writeStored(WORKSPACE_KEY, clean).then(function () {
      return clean;
    });
  }

  function persistLocale(locale) {
    var clean = normalizeLocale(locale) || detectLocale();
    if (clean !== "de" && clean !== "en") clean = "en";
    cachedLocale = clean;
    return writeStored(LOCALE_KEY, clean).then(function () {
      return clean;
    });
  }

  var CRM_LOCALE_KEYS = [
    "locale",
    "lang",
    "language",
    "i18nextLng",
    "twenty-locale",
    "growthos.locale",
    "crm.locale",
    "spv.locale",
  ];

  function writeStorageLocale(storage, locale) {
    if (!storage || typeof storage.setItem !== "function") return;
    for (var i = 0; i < CRM_LOCALE_KEYS.length; i++) {
      try {
        storage.setItem(CRM_LOCALE_KEYS[i], locale);
      } catch (e) {}
    }
  }

  function crmStorageLocale(locale) {
    var clean = locale === "de" ? "de" : "en";
    try {
      var href = currentHref();
      var parsed = new URL(href, AUTH_ORIGIN);
      if (workspaceFromUrl(href) && !isLoginPath(parsed.pathname) && clean === "de") {
        return "de-DE";
      }
    } catch (e) {}
    return clean;
  }

  function syncCrmLocale(locale) {
    var clean = locale === "de" ? "de" : "en";
    var stored = crmStorageLocale(clean);
    try {
      if (root.document && root.document.documentElement) {
        root.document.documentElement.lang = clean;
        root.document.documentElement.setAttribute("lang", clean);
      }
    } catch (e) {}
    try {
      writeStorageLocale(root.localStorage, stored);
    } catch (e2) {}
    try {
      writeStorageLocale(root.sessionStorage, stored);
    } catch (e3) {}
    try {
      if (root.document) {
        root.document.cookie = "locale=" + stored + "; path=/; SameSite=Lax";
        root.document.cookie = "lang=" + stored + "; path=/; SameSite=Lax";
        root.document.cookie = "NEXT_LOCALE=" + stored + "; path=/; SameSite=Lax";
      }
    } catch (e4) {}
    return clean;
  }

  function applyLocale(locale) {
    var clean = normalizeLocale(locale);
    if (clean !== "de" && clean !== "en") clean = detectLocale();
    cachedLocale = clean;
    syncCrmLocale(clean);
    return clean;
  }

  function setLocale(locale) {
    var clean = applyLocale(locale);
    return persistLocale(clean).then(function () {
      if (root.dispatchEvent && typeof root.CustomEvent === "function") {
        try {
          root.dispatchEvent(new root.CustomEvent("spv:locale-changed", { detail: { locale: clean } }));
        } catch (e) {}
      }
      return clean;
    });
  }

  function clearWorkspace() {
    writeMemory(WORKSPACE_KEY, "");
    var Preferences = plugin("Preferences");
    if (Preferences && typeof Preferences.remove === "function") {
      return Promise.resolve(Preferences.remove({ key: WORKSPACE_KEY })).catch(function () {});
    }
    if (Preferences && typeof Preferences.set === "function") {
      return Promise.resolve(Preferences.set({ key: WORKSPACE_KEY, value: "" })).catch(function () {});
    }
    return Promise.resolve();
  }

  function markLoggedOut() {
    writeMemory(LOGGED_OUT_KEY, "1");
    writeMemory(WORKSPACE_KEY, "");
    return Promise.all([writeStored(LOGGED_OUT_KEY, "1"), clearWorkspace()]).then(function () {
      return true;
    });
  }

  function clearLoggedOut() {
    writeMemory(LOGGED_OUT_KEY, "");
    var Preferences = plugin("Preferences");
    if (Preferences && typeof Preferences.remove === "function") {
      return Promise.resolve(Preferences.remove({ key: LOGGED_OUT_KEY })).catch(function () {});
    }
    if (Preferences && typeof Preferences.set === "function") {
      return Promise.resolve(Preferences.set({ key: LOGGED_OUT_KEY, value: "" })).catch(function () {});
    }
    return Promise.resolve();
  }

  function isLoggedOutValue(value) {
    var raw = String(value || "")
      .trim()
      .toLowerCase();
    return raw === "1" || raw === "true" || raw === "yes";
  }

  function currentHref() {
    try {
      return (root.location && root.location.href) || AUTH_ORIGIN + "/";
    } catch (e) {
      return AUTH_ORIGIN + "/";
    }
  }

  function captureCurrentContext() {
    var href = currentHref();
    var workspace = workspaceFromUrl(href);
    var stored = normalizeLocale(cachedLocale || readMemory(LOCALE_KEY) || "");
    var locale = stored === "de" || stored === "en" ? stored : detectLocale();
    var tasks = [];
    if (!(stored === "de" || stored === "en")) tasks.push(persistLocale(locale));
    else applyLocale(stored);
    if (workspace && !root.__SPV_SIGNING_OUT) {
      tasks.push(clearLoggedOut());
      tasks.push(persistWorkspace(workspace));
    }
    return Promise.all(tasks).then(function () {
      return { workspace: workspace, locale: locale };
    });
  }

  function shouldRestoreWorkspace(href, subdomain) {
    if (!subdomain || !SUBDOMAIN_RE.test(subdomain)) return false;
    if (isAuthReturnUrl(href)) return false;
    var host = hostnameOf(href);
    if (host !== AUTH_HOST) return false;
    try {
      var parsed = new URL(href, AUTH_ORIGIN);
      if (parsed.searchParams.get("loginToken") || parsed.searchParams.get("token")) return false;
      if (parsed.pathname.indexOf("/auth") === 0 || parsed.pathname.indexOf("/api/") === 0) return false;
      if (parsed.pathname.indexOf("/mobile/auth-return") === 0) return false;
      return isLoginPath(parsed.pathname);
    } catch (e) {
      return false;
    }
  }

  function restoreWorkspace(options) {
    var opts = options || {};
    if (root.__SPV_SIGNING_OUT) {
      return Promise.resolve({ restored: false, reason: "signing-out" });
    }
    if (restored && !opts.force) {
      return Promise.resolve({ restored: false, reason: "already-restored" });
    }
    restored = true;
    var href = currentHref();
    return Promise.all([readStored(WORKSPACE_KEY), readStored(LOCALE_KEY), readStored(LOGGED_OUT_KEY)]).then(function (values) {
      var subdomain = String(values[0] || "").toLowerCase();
      var locale = normalizeLocale(values[1] || "");
      var loggedOut = isLoggedOutValue(values[2] || readMemory(LOGGED_OUT_KEY) || "");
      if (locale === "de" || locale === "en") {
        cachedLocale = locale;
        applyLocale(locale);
      }
      if (loggedOut) {
        return { restored: false, reason: "logged-out", workspace: subdomain, locale: locale };
      }
      if (!shouldRestoreWorkspace(href, subdomain)) {
        return { restored: false, reason: "skip", workspace: subdomain, locale: locale };
      }
      var next = workspaceUrl(subdomain);
      if (!next) {
        return { restored: false, reason: "invalid-workspace", locale: locale };
      }
      if (opts.navigate !== false && root.location) {
        root.location.href = next;
      }
      return { restored: true, url: next, workspace: subdomain, locale: locale };
    });
  }

  function resetForTests() {
    started = false;
    restored = false;
    memoryStore = {};
    cachedLocale = "";
    startPromise = null;
  }

  function notifyLocaleChanged(locale) {
    if (root.dispatchEvent && typeof root.CustomEvent === "function") {
      try {
        root.dispatchEvent(new root.CustomEvent("spv:locale-changed", { detail: { locale: locale } }));
      } catch (e) {}
    }
  }

  function start() {
    if (startPromise) return startPromise;
    started = true;
    if (!isNative() && !(root.__SPV_PREFS_ALLOW_NON_NATIVE)) {
      startPromise = Promise.resolve();
      return startPromise;
    }
    startPromise = readStored(LOCALE_KEY).then(function (stored) {
      var locale = normalizeLocale(stored || "");
      if (locale === "de" || locale === "en") {
        cachedLocale = locale;
        applyLocale(locale);
        notifyLocaleChanged(locale);
      }
      return restoreWorkspace();
    }).then(function () {
      return captureCurrentContext();
    });
    return startPromise;
  }

  var api = {
    WORKSPACE_KEY: WORKSPACE_KEY,
    LOCALE_KEY: LOCALE_KEY,
    LOGGED_OUT_KEY: LOGGED_OUT_KEY,
    normalizeLocale: normalizeLocale,
    detectLocale: detectLocale,
    workspaceFromHost: workspaceFromHost,
    workspaceFromUrl: workspaceFromUrl,
    workspaceUrl: workspaceUrl,
    isLoginPath: isLoginPath,
    persistWorkspace: persistWorkspace,
    persistLocale: persistLocale,
    applyLocale: applyLocale,
    syncCrmLocale: syncCrmLocale,
    setLocale: setLocale,
    clearWorkspace: clearWorkspace,
    markLoggedOut: markLoggedOut,
    clearLoggedOut: clearLoggedOut,
    captureCurrentContext: captureCurrentContext,
    shouldRestoreWorkspace: shouldRestoreWorkspace,
    restoreWorkspace: restoreWorkspace,
    readStored: readStored,
    resetForTests: resetForTests,
    start: start,
  };

  root.SPVAppPreferences = api;
  root.SPVNative = root.SPVNative || {};
  root.SPVNative.restoreWorkspace = restoreWorkspace;
  root.SPVNative.captureWorkspacePreferences = captureCurrentContext;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (isNative()) {
    start();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
