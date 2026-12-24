(function (root) {
  var THROTTLE_MS = 90 * 24 * 60 * 60 * 1000;
  var LAST_PROMPT_KEY = "spv.inAppReview.lastPromptAt";
  var FIRST_DEAL_KEY = "spv.inAppReview.firstDealCompleted";
  var FIRST_DOCUMENT_KEY = "spv.inAppReview.firstDocumentSigned";
  var POSITIVE_MILESTONES = {
    "deal-completed": FIRST_DEAL_KEY,
    "document-signed": FIRST_DOCUMENT_KEY,
  };
  var started = false;
  var observing = false;
  var inFlight = false;
  var sessionError = false;
  var sawUserGesture = false;
  var memoryStore = {};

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

  function nowMs(options) {
    if (options && typeof options.now === "number") return options.now;
    return Date.now();
  }

  function normalizeMilestone(value) {
    var raw = value;
    if (raw && typeof raw === "object") {
      raw = raw.type || raw.milestone || raw.name || "";
    }
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/_/g, "-");
  }

  function milestoneStorageKey(milestone) {
    return POSITIVE_MILESTONES[milestone] || "";
  }

  function canPrompt(state) {
    var snapshot = state || {};
    if (snapshot.fromLaunch) return { ok: false, reason: "launch" };
    if (snapshot.hadError) return { ok: false, reason: "error" };
    if (!milestoneStorageKey(snapshot.milestone)) {
      return { ok: false, reason: "unsupported-milestone" };
    }
    if (snapshot.alreadySeen) return { ok: false, reason: "not-first" };
    var lastPromptAt = Number(snapshot.lastPromptAt || 0);
    var current = Number(snapshot.now || 0);
    if (lastPromptAt > 0 && current - lastPromptAt < THROTTLE_MS) {
      return { ok: false, reason: "throttled" };
    }
    return { ok: true, reason: "eligible" };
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
          return result && result.value != null ? String(result.value) : null;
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

  function markError() {
    sessionError = true;
  }

  function resetForTests() {
    started = false;
    observing = false;
    inFlight = false;
    sessionError = false;
    sawUserGesture = false;
    memoryStore = {};
  }

  function recognizePositiveMilestone(input) {
    var snapshot = input && typeof input === "object" ? input : { text: input };
    var text = String(
      snapshot.text ||
        snapshot.label ||
        snapshot.stage ||
        snapshot.status ||
        snapshot.milestone ||
        snapshot.type ||
        "",
    )
      .trim()
      .toLowerCase();
    var path = String(snapshot.path || snapshot.url || "").toLowerCase();
    if (!text && !path) return "";
    if (
      /deal-completed|document-signed/.test(text) ||
      snapshot.milestone === "deal-completed" ||
      snapshot.milestone === "document-signed"
    ) {
      return normalizeMilestone(snapshot.milestone || text);
    }
    var dealContext =
      snapshot.kind === "deal" ||
      /opportunit|deal|pipeline/.test(path) ||
      /deal|opportunity|stage|pipeline|phase/.test(text);
    var documentContext =
      snapshot.kind === "document" ||
      /sign|document|envelope|vertrag/.test(path) ||
      /sign|document|envelope|vertrag|unterschrift/.test(text);
    if (dealContext && /\b(won|customer|gewonnen|kunde)\b/.test(text)) {
      return "deal-completed";
    }
    if (documentContext && /\b(signed|completed|unterschrieben|abgeschlossen)\b/.test(text)) {
      return "document-signed";
    }
    return "";
  }

  function noteUserGesture() {
    sawUserGesture = true;
  }

  function considerRecognizedMilestone(snapshot) {
    if (!sawUserGesture) {
      return Promise.resolve({ prompted: false, reason: "launch" });
    }
    var milestone = recognizePositiveMilestone(snapshot);
    if (!milestone) {
      return Promise.resolve({ prompted: false, reason: "unrecognized" });
    }
    return onPositiveMilestone(milestone, { hadError: false });
  }

  function observePositiveMilestones() {
    if (observing) return;
    observing = true;
    if (!root.addEventListener) return;
    root.addEventListener("pointerdown", noteUserGesture, true);
    root.addEventListener("keydown", noteUserGesture, true);
    root.addEventListener("click", function (event) {
      noteUserGesture();
      var target = event && event.target;
      var text = "";
      try {
        var node = target && target.closest ? target.closest("button, a, [role='button'], [role='option'], [role='menuitem']") : target;
        text = ((node && (node.innerText || node.textContent)) || "") + " " +
          ((node && node.getAttribute && (node.getAttribute("aria-label") || "")) || "");
      } catch (e) {}
      considerRecognizedMilestone({
        text: text,
        path: (root.location && root.location.pathname) || "",
      }).catch(function () {});
    }, true);
  }

  function requestNativeReview() {
    var InAppReview = plugin("InAppReview");
    if (!InAppReview || typeof InAppReview.requestReview !== "function") {
      return Promise.resolve({ prompted: false, reason: "plugin-unavailable" });
    }
    return Promise.resolve(InAppReview.requestReview()).then(function () {
      return { prompted: true, reason: "requested" };
    });
  }

  function onPositiveMilestone(milestone, options) {
    var opts = options || {};
    var normalized = normalizeMilestone(milestone);
    if (!isNative() && !opts.allowNonNativeForTests) {
      return Promise.resolve({ prompted: false, reason: "unavailable" });
    }
    if (opts.fromLaunch) {
      return Promise.resolve({ prompted: false, reason: "launch" });
    }
    if (opts.hadError || opts.error || sessionError) {
      return Promise.resolve({ prompted: false, reason: "error" });
    }
    if (inFlight) {
      return Promise.resolve({ prompted: false, reason: "in-flight" });
    }

    var seenKey = milestoneStorageKey(normalized);
    if (!seenKey) {
      return Promise.resolve({ prompted: false, reason: "unsupported-milestone" });
    }

    inFlight = true;
    var current = nowMs(opts);
    return Promise.all([readStored(LAST_PROMPT_KEY), readStored(seenKey)])
      .then(function (values) {
        var decision = canPrompt({
          milestone: normalized,
          now: current,
          lastPromptAt: values[0],
          alreadySeen: values[1] === "1",
          hadError: false,
          fromLaunch: false,
        });
        if (!decision.ok) {
          return { prompted: false, reason: decision.reason };
        }
        return requestNativeReview().then(function (result) {
          if (!result.prompted) return result;
          return Promise.all([
            writeStored(seenKey, "1"),
            writeStored(LAST_PROMPT_KEY, String(current)),
          ]).then(function () {
            return result;
          });
        });
      })
      .catch(function () {
        markError();
        return { prompted: false, reason: "error" };
      })
      .then(function (result) {
        inFlight = false;
        return result;
      });
  }

  function allowedMessageOrigin(origin) {
    try {
      var host = new URL(origin).hostname.toLowerCase();
      if (host === "crm.scalepoint-ventures.com") return true;
      if (host.length > ".crm.scalepoint-ventures.com".length &&
        host.slice(-".crm.scalepoint-ventures.com".length) === ".crm.scalepoint-ventures.com") {
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function handleBridgeEvent(event) {
    var detail = event && event.detail ? event.detail : event;
    if (!detail) return;
    if (detail.error || detail.ok === false) {
      markError();
      return;
    }
    onPositiveMilestone(detail, { hadError: false }).catch(function () {});
  }

  function handleMessage(event) {
    if (!event || !allowedMessageOrigin(event.origin)) return;
    var data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type !== "spv:positive-milestone" && data.type !== "spv:native-milestone") return;
    handleBridgeEvent({ detail: data });
  }

  function start() {
    if (started) return;
    started = true;
    if (!root.addEventListener) return;

    root.addEventListener("error", markError);
    root.addEventListener("unhandledrejection", markError);
    root.addEventListener("spv:positive-milestone", handleBridgeEvent);
    root.addEventListener("spv:native-milestone", handleBridgeEvent);
    root.addEventListener("message", handleMessage);
    observePositiveMilestones();
  }

  var api = {
    THROTTLE_MS: THROTTLE_MS,
    LAST_PROMPT_KEY: LAST_PROMPT_KEY,
    FIRST_DEAL_KEY: FIRST_DEAL_KEY,
    FIRST_DOCUMENT_KEY: FIRST_DOCUMENT_KEY,
    canPrompt: canPrompt,
    normalizeMilestone: normalizeMilestone,
    recognizePositiveMilestone: recognizePositiveMilestone,
    considerRecognizedMilestone: considerRecognizedMilestone,
    observePositiveMilestones: observePositiveMilestones,
    onPositiveMilestone: onPositiveMilestone,
    markError: markError,
    resetForTests: resetForTests,
    start: start,
  };

  root.SPVInAppReview = api;
  root.SPVNative = root.SPVNative || {};
  root.SPVNative.onPositiveMilestone = onPositiveMilestone;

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
