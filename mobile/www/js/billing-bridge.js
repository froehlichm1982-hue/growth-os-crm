(function (root) {
  var IOS_SKUS = {
    soloMonthly: "com.scalepointventures.crm.solo.monthly",
    soloYearly: "com.scalepointventures.crm.solo.yearly",
  };
  var ANDROID_SKUS = {
    soloMonthly: "spv_crm_solo_monthly",
    soloYearly: "spv_crm_solo_yearly",
  };
  var started = false;
  var configured = false;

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

  function readKey(value) {
    var key = String(value || "").trim();
    if (!key) return "";
    if (/placeholder|your[_-]?api|changeme|todo/i.test(key)) return "";
    return key;
  }

  function publicApiKey() {
    var fromWindow = readKey(root.SPV_REVENUECAT_API_KEY || root.SPV_REVENUECAT_PUBLIC_API_KEY);
    if (fromWindow) return fromWindow;
    try {
      var cfg = cap() && cap().config && cap().config.plugins && cap().config.plugins.Purchases;
      if (cfg) {
        var platform = "";
        try {
          platform = cap().getPlatform ? String(cap().getPlatform() || "") : "";
        } catch (e) {}
        if (platform === "ios") return readKey(cfg.iosApiKey || cfg.apiKey);
        if (platform === "android") return readKey(cfg.androidApiKey || cfg.apiKey);
        return readKey(cfg.apiKey || cfg.iosApiKey || cfg.androidApiKey);
      }
    } catch (e2) {}
    return "";
  }

  function platformName() {
    try {
      if (cap() && typeof cap().getPlatform === "function") {
        return String(cap().getPlatform() || "");
      }
    } catch (e) {}
    return "";
  }

  function currentSkus() {
    return platformName() === "android" ? ANDROID_SKUS : IOS_SKUS;
  }

  function purchasesPlugin() {
    return plugin("Purchases") || plugin("PurchasesPlugin") || null;
  }

  function status() {
    var key = publicApiKey();
    var pluginRef = purchasesPlugin();
    if (!isNative() && !root.__SPV_BILLING_ALLOW_NON_NATIVE) {
      return { ready: false, configured: false, reason: "unavailable", skus: currentSkus() };
    }
    if (!key) {
      return { ready: false, configured: false, reason: "missing-api-key", skus: currentSkus() };
    }
    if (!pluginRef || typeof pluginRef.configure !== "function") {
      return { ready: false, configured: false, reason: "plugin-unavailable", skus: currentSkus() };
    }
    return { ready: true, configured: configured, reason: configured ? "configured" : "ready", skus: currentSkus() };
  }

  function configure() {
    var snapshot = status();
    if (!snapshot.ready) {
      return Promise.resolve(snapshot);
    }
    var Purchases = purchasesPlugin();
    var apiKey = publicApiKey();
    return Promise.resolve(Purchases.configure({ apiKey: apiKey }))
      .then(function () {
        configured = true;
        return status();
      })
      .catch(function () {
        configured = false;
        return { ready: false, configured: false, reason: "configure-failed", skus: currentSkus() };
      });
  }

  function getOfferings() {
    var snapshot = status();
    if (!snapshot.ready || !configured) {
      return Promise.resolve({ ok: false, reason: snapshot.reason || "not-configured", offerings: null });
    }
    var Purchases = purchasesPlugin();
    if (!Purchases || typeof Purchases.getOfferings !== "function") {
      return Promise.resolve({ ok: false, reason: "plugin-unavailable", offerings: null });
    }
    return Promise.resolve(Purchases.getOfferings())
      .then(function (offerings) {
        return { ok: true, reason: "ok", offerings: offerings || null };
      })
      .catch(function () {
        return { ok: false, reason: "offerings-failed", offerings: null };
      });
  }

  function purchaseSku(sku) {
    var productId = String(sku || "");
    var skus = currentSkus();
    var allowed = productId === skus.soloMonthly || productId === skus.soloYearly;
    if (!allowed) {
      return Promise.resolve({ ok: false, reason: "unknown-sku", sku: productId });
    }
    var snapshot = status();
    if (!snapshot.ready || !configured) {
      return Promise.resolve({
        ok: false,
        reason: snapshot.reason || "not-configured",
        sku: productId,
      });
    }
    return Promise.resolve({
      ok: false,
      reason: "purchase-ui-not-enabled",
      sku: productId,
    });
  }

  function start() {
    if (started) return Promise.resolve(status());
    started = true;
    return configure();
  }

  function resetForTests() {
    started = false;
    configured = false;
  }

  var api = {
    publicApiKey: publicApiKey,
    skus: currentSkus,
    status: status,
    configure: configure,
    getOfferings: getOfferings,
    purchaseSku: purchaseSku,
    start: start,
    resetForTests: resetForTests,
  };

  Object.defineProperty(api, "SKUS", {
    enumerable: true,
    get: currentSkus,
  });

  root.SPVBillingBridge = api;
  root.SPVNative = root.SPVNative || {};
  root.SPVNative.billingStatus = status;
  root.SPVNative.configureBilling = configure;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
