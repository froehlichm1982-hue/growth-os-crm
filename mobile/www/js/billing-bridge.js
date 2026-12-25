(function (root) {
  var IOS_SKUS = {
    soloMonthly: "com.scalepointventures.crm.solo.monthly",
    soloYearly: "com.scalepointventures.crm.solo.yearly",
  };
  var ANDROID_SKUS = {
    soloMonthly: "spv_crm_solo_monthly",
    soloYearly: "spv_crm_solo_yearly",
  };
  var OFFERING_ID = "default";
  var ENTITLEMENT_ID = "solo";
  var PACKAGE_IDS = {
    monthly: "$rc_monthly",
    yearly: "$rc_annual",
  };
  var started = false;
  var configured = false;
  var cachedOfferings = null;
  var cachedPrices = { monthly: "", yearly: "" };
  var cachedEntitlements = {};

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
    var platform = platformName();
    var fromWindow = "";
    if (platform === "android") {
      fromWindow = readKey(root.SPV_REVENUECAT_ANDROID_KEY || root.REVENUECAT_ANDROID_KEY);
    } else if (platform === "ios") {
      fromWindow = readKey(root.SPV_REVENUECAT_IOS_KEY || root.REVENUECAT_IOS_KEY);
    }
    if (!fromWindow) {
      fromWindow = readKey(
        root.SPV_REVENUECAT_API_KEY ||
          root.SPV_REVENUECAT_PUBLIC_API_KEY ||
          root.SPV_REVENUECAT_ANDROID_KEY ||
          root.SPV_REVENUECAT_IOS_KEY ||
          root.REVENUECAT_ANDROID_KEY ||
          root.REVENUECAT_IOS_KEY,
      );
    }
    if (fromWindow) return fromWindow;
    try {
      var cfg = cap() && cap().config && cap().config.plugins && cap().config.plugins.Purchases;
      if (cfg) {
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

  function customerInfoFrom(result) {
    if (!result) return null;
    if (result.customerInfo) return result.customerInfo;
    return result;
  }

  function entitlementIsActive(customerInfo, entitlementId) {
    try {
      var active = customerInfo && customerInfo.entitlements && customerInfo.entitlements.active;
      if (!active) return false;
      var info = active[entitlementId];
      if (!info) return false;
      if (info.isActive === false) return false;
      return true;
    } catch (e) {
      return false;
    }
  }

  function defaultOffering(offerings) {
    if (!offerings) return null;
    if (offerings.all && offerings.all[OFFERING_ID]) return offerings.all[OFFERING_ID];
    if (offerings.current && String(offerings.current.identifier || "") === OFFERING_ID) {
      return offerings.current;
    }
    if (offerings[OFFERING_ID]) return offerings[OFFERING_ID];
    return offerings.current || null;
  }

  function packagesOf(offering) {
    if (!offering) return [];
    if (offering.availablePackages && offering.availablePackages.length) {
      return offering.availablePackages;
    }
    var list = [];
    if (offering.monthly) list.push(offering.monthly);
    if (offering.annual) list.push(offering.annual);
    return list;
  }

  function findPackage(offerings, packageId) {
    var offering = defaultOffering(offerings);
    var packages = packagesOf(offering);
    var wanted = String(packageId || "");
    for (var i = 0; i < packages.length; i++) {
      var pkg = packages[i];
      if (pkg && String(pkg.identifier || "") === wanted) return pkg;
    }
    if (wanted === PACKAGE_IDS.monthly && offering && offering.monthly) return offering.monthly;
    if (wanted === PACKAGE_IDS.yearly && offering && offering.annual) return offering.annual;
    return null;
  }

  function priceStringOf(pkg) {
    if (!pkg) return "";
    var product = pkg.product || pkg.storeProduct || {};
    return String(product.priceString || product.price_string || pkg.priceString || "").trim();
  }

  function rememberOfferings(offerings) {
    cachedOfferings = offerings || null;
    cachedPrices = {
      monthly: priceStringOf(findPackage(offerings, PACKAGE_IDS.monthly)),
      yearly: priceStringOf(findPackage(offerings, PACKAGE_IDS.yearly)),
    };
  }

  function packagePrices() {
    return {
      monthly: cachedPrices.monthly || "",
      yearly: cachedPrices.yearly || "",
    };
  }

  function isEntitlementActive(id) {
    return cachedEntitlements[String(id || ENTITLEMENT_ID)] === true;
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
        rememberOfferings(offerings || null);
        return { ok: true, reason: "ok", offerings: offerings || null, offeringId: OFFERING_ID };
      })
      .catch(function () {
        return { ok: false, reason: "offerings-failed", offerings: null };
      });
  }

  function checkEntitlement(id) {
    var entitlementId = String(id || ENTITLEMENT_ID);
    var snapshot = status();
    if (!snapshot.ready || !configured) {
      cachedEntitlements[entitlementId] = false;
      return Promise.resolve({
        ok: false,
        active: false,
        entitlement: entitlementId,
        reason: snapshot.reason || "not-configured",
      });
    }
    var Purchases = purchasesPlugin();
    if (!Purchases || typeof Purchases.getCustomerInfo !== "function") {
      cachedEntitlements[entitlementId] = false;
      return Promise.resolve({
        ok: false,
        active: false,
        entitlement: entitlementId,
        reason: "plugin-unavailable",
      });
    }
    return Promise.resolve(Purchases.getCustomerInfo())
      .then(function (result) {
        var info = customerInfoFrom(result);
        var active = entitlementIsActive(info, entitlementId);
        cachedEntitlements[entitlementId] = active;
        return {
          ok: true,
          active: active,
          entitlement: entitlementId,
          reason: active ? "active" : "inactive",
          customerInfo: info || null,
        };
      })
      .catch(function () {
        cachedEntitlements[entitlementId] = false;
        return {
          ok: false,
          active: false,
          entitlement: entitlementId,
          reason: "customer-info-failed",
        };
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
    var Purchases = purchasesPlugin();
    if (Purchases && typeof Purchases.getProducts === "function") {
      return Promise.resolve(Purchases.getProducts({ productIdentifiers: [productId] }))
        .then(function (result) {
          var products = (result && (result.products || result)) || [];
          var product = products[0];
          if (!product) return { ok: false, reason: "product-unavailable", sku: productId };
          if (typeof Purchases.purchaseStoreProduct === "function") {
            return Promise.resolve(Purchases.purchaseStoreProduct({ product: product })).then(function (purchase) {
              return { ok: true, reason: "purchased", sku: productId, purchase: purchase || null };
            });
          }
          return { ok: false, reason: "purchase-unavailable", sku: productId };
        })
        .catch(function () {
          return { ok: false, reason: "purchase-failed", sku: productId };
        });
    }
    if (Purchases && typeof Purchases.purchaseStoreProduct === "function") {
      return Promise.resolve(Purchases.purchaseStoreProduct({ product: { identifier: productId } }))
        .then(function (purchase) {
          return { ok: true, reason: "purchased", sku: productId, purchase: purchase || null };
        })
        .catch(function () {
          return { ok: false, reason: "purchase-failed", sku: productId };
        });
    }
    return Promise.resolve({
      ok: false,
      reason: "purchase-unavailable",
      sku: productId,
    });
  }

  function skuForPackage(packageId) {
    var skus = currentSkus();
    if (packageId === PACKAGE_IDS.yearly) return skus.soloYearly;
    return skus.soloMonthly;
  }

  function purchaseOfferingPackage(packageId) {
    var wanted = String(packageId || PACKAGE_IDS.monthly);
    var snapshot = status();
    if (!snapshot.ready || !configured) {
      return Promise.resolve({
        ok: false,
        reason: snapshot.reason || "not-configured",
        packageId: wanted,
      });
    }
    var Purchases = purchasesPlugin();
    return getOfferings().then(function (result) {
      var pkg = result && result.ok ? findPackage(result.offerings, wanted) : null;
      if (pkg && Purchases && typeof Purchases.purchasePackage === "function") {
        return Promise.resolve(Purchases.purchasePackage({ aPackage: pkg }))
          .then(function (purchase) {
            return checkEntitlement(ENTITLEMENT_ID).then(function (entitlement) {
              return {
                ok: true,
                reason: "purchased",
                packageId: wanted,
                offeringId: OFFERING_ID,
                purchase: purchase || null,
                entitlement: entitlement,
              };
            });
          })
          .catch(function () {
            return { ok: false, reason: "purchase-failed", packageId: wanted };
          });
      }
      return purchaseSku(skuForPackage(wanted)).then(function (fallback) {
        if (!fallback || !fallback.ok) {
          return fallback || { ok: false, reason: "package-unavailable", packageId: wanted };
        }
        return checkEntitlement(ENTITLEMENT_ID).then(function (entitlement) {
          return {
            ok: true,
            reason: "purchased-sku-fallback",
            packageId: wanted,
            sku: fallback.sku,
            purchase: fallback.purchase || null,
            entitlement: entitlement,
          };
        });
      });
    });
  }

  function purchaseSoloPlan(period) {
    var yearly =
      period === "yearly" ||
      period === "annual" ||
      period === PACKAGE_IDS.yearly ||
      period === currentSkus().soloYearly;
    return purchaseOfferingPackage(yearly ? PACKAGE_IDS.yearly : PACKAGE_IDS.monthly);
  }

  function restorePurchases() {
    var snapshot = status();
    if (!snapshot.ready || !configured) {
      return Promise.resolve({
        ok: false,
        reason: snapshot.reason || "not-configured",
      });
    }
    var Purchases = purchasesPlugin();
    if (!Purchases || typeof Purchases.restorePurchases !== "function") {
      return Promise.resolve({ ok: false, reason: "restore-unavailable" });
    }
    return Promise.resolve(Purchases.restorePurchases())
      .then(function (result) {
        return checkEntitlement(ENTITLEMENT_ID).then(function (entitlement) {
          return { ok: true, reason: "restored", result: result || null, entitlement: entitlement };
        });
      })
      .catch(function () {
        return { ok: false, reason: "restore-failed" };
      });
  }

  function refresh() {
    var snapshot = status();
    if (!snapshot.ready || !configured) {
      cachedOfferings = null;
      cachedPrices = { monthly: "", yearly: "" };
      cachedEntitlements[ENTITLEMENT_ID] = false;
      return Promise.resolve({
        ok: false,
        reason: snapshot.reason || "not-configured",
        prices: packagePrices(),
        soloActive: false,
      });
    }
    return Promise.all([getOfferings(), checkEntitlement(ENTITLEMENT_ID)]).then(function (results) {
      return {
        ok: true,
        reason: "ok",
        offerings: results[0],
        entitlement: results[1],
        prices: packagePrices(),
        soloActive: isEntitlementActive(ENTITLEMENT_ID),
      };
    });
  }

  function start() {
    if (started) return Promise.resolve(status());
    started = true;
    return configure().then(function (snapshot) {
      if (!snapshot || !snapshot.configured) return snapshot;
      return refresh().then(function () {
        return status();
      });
    });
  }

  function resetForTests() {
    started = false;
    configured = false;
    cachedOfferings = null;
    cachedPrices = { monthly: "", yearly: "" };
    cachedEntitlements = {};
  }

  var api = {
    OFFERING_ID: OFFERING_ID,
    ENTITLEMENT_ID: ENTITLEMENT_ID,
    PACKAGE_IDS: PACKAGE_IDS,
    publicApiKey: publicApiKey,
    skus: currentSkus,
    status: status,
    configure: configure,
    getOfferings: getOfferings,
    checkEntitlement: checkEntitlement,
    isEntitlementActive: isEntitlementActive,
    packagePrices: packagePrices,
    purchaseSku: purchaseSku,
    purchaseOfferingPackage: purchaseOfferingPackage,
    purchaseSoloPlan: purchaseSoloPlan,
    restorePurchases: restorePurchases,
    refresh: refresh,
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
  root.SPVNative.restorePurchases = restorePurchases;
  root.SPVNative.checkSoloEntitlement = function () {
    return checkEntitlement(ENTITLEMENT_ID);
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
