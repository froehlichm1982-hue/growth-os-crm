
(function () {
  var SERVER_URL = "https://crm.scalepoint-ventures.com";
  var STRINGS = {
    en: {
      offlineBanner: "You are offline. ScalePoint CRM will reconnect automatically.",
      lede: "Pipeline, contacts and the next step for every deal.",
      connecting: "Connecting to your workspace…",
      reconnect: "Retry",
      share: "Share ScalePoint CRM",
      nativeTitle: "Native app",
      nativeBody:
        "This installed app keeps workspace sign-in inside ScalePoint CRM, shows a native offline screen, and opens other websites in the system browser.",
      billing: "Plan and billing: Managed by company administrator on the web.",
      offline: "No network connection. Check Wi-Fi or mobile data, then reconnect.",
      online: "Back online. Opening ScalePoint CRM…",
    },
    de: {
      offlineBanner:
        "Du bist offline. ScalePoint CRM verbindet sich automatisch neu.",
      lede: "Pipeline, Kontakte und der nächste Schritt für jeden Deal.",
      connecting: "Verbindung zu deinem Workspace…",
      reconnect: "Erneut versuchen",
      share: "ScalePoint CRM teilen",
      nativeTitle: "Native App",
      nativeBody:
        "Diese installierte App hält die Workspace-Anmeldung in ScalePoint CRM, zeigt einen nativen Offline-Bildschirm und öffnet andere Websites im Systembrowser.",
      billing:
        "Plan und Abrechnung: Wird vom Unternehmensadministrator im Web verwaltet.",
      offline:
        "Keine Netzverbindung. Prüfe WLAN oder mobile Daten und verbinde dich neu.",
      online: "Wieder online. ScalePoint CRM wird geöffnet…",
    },
  };

  var lang = (navigator.language || "en").toLowerCase().indexOf("de") === 0 ? "de" : "en";
  var t = STRINGS[lang];
  document.documentElement.lang = lang;

  document.querySelectorAll("[data-i18n]").forEach(function (el) {
    var key = el.getAttribute("data-i18n");
    if (key && t[key]) el.textContent = t[key];
  });

  function plugins() {
    return (window.Capacitor && window.Capacitor.Plugins) || {};
  }

  function setStatus(text) {
    var status = document.getElementById("status");
    if (status) status.textContent = text;
  }

  function setOfflineBanner(offline) {
    var banner = document.getElementById("offline-banner");
    if (banner) banner.hidden = !offline;
  }

  function haptic() {
    var Haptics = plugins().Haptics;
    if (Haptics && Haptics.impact) {
      Haptics.impact({ style: "LIGHT" }).catch(function () {});
    }
  }

  function openCrm() {
    window.location.href = SERVER_URL;
  }

  function openedAsOfflineFallback() {
    try {
      return /(?:\?|&)offline=1(?:&|$)/.test(window.location.search || "");
    } catch (e) {
      return false;
    }
  }

  async function currentOnline() {
    var Network = plugins().Network;
    if (Network && Network.getStatus) {
      try {
        var status = await Network.getStatus();
        return !!status.connected;
      } catch (e) {}
    }
    return navigator.onLine !== false;
  }

  async function reconnect() {
    haptic();
    var online = await currentOnline();
    setOfflineBanner(!online);
    if (!online) {
      setStatus(t.offline);
      return;
    }
    setStatus(t.online);
    var Preferences = plugins().Preferences;
    if (Preferences && Preferences.set) {
      Preferences.set({ key: "lastReconnectAt", value: String(Date.now()) }).catch(function () {});
    }
    openCrm();
  }

  async function shareApp() {
    haptic();
    if (window.GrowthOsNative && window.GrowthOsNative.share) {
      try {
        await window.GrowthOsNative.share();
        return;
      } catch (e) {}
    }
  }

  function openExternal(url) {
    haptic();
    if (window.GrowthOsNative && window.GrowthOsNative.openExternal) {
      window.GrowthOsNative.openExternal(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  document.getElementById("reconnect").addEventListener("click", reconnect);
  document.getElementById("share").addEventListener("click", shareApp);
  document.querySelectorAll("a[data-external]").forEach(function (link) {
    link.addEventListener("click", function (event) {
      event.preventDefault();
      openExternal(link.href);
    });
  });

  async function boot() {
    var StatusBar = plugins().StatusBar;
    var SplashScreen = plugins().SplashScreen;
    var Network = plugins().Network;
    var App = plugins().App;

    if (StatusBar && StatusBar.setBackgroundColor) {
      StatusBar.setBackgroundColor({ color: "#111E32" }).catch(function () {});
    }
    if (StatusBar && StatusBar.setStyle) {
      StatusBar.setStyle({ style: "DARK" }).catch(function () {});
    }
    if (StatusBar && StatusBar.setOverlaysWebView) {
      StatusBar.setOverlaysWebView({ overlay: false }).catch(function () {});
    }
    if (SplashScreen && SplashScreen.hide) {
      SplashScreen.hide().catch(function () {});
    }

    var online = await currentOnline();
    setOfflineBanner(!online);
    setStatus(online ? t.connecting : t.offline);
    if (online && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
      // errorPath or native offline fallback landed here; retry the live CRM when the network is up.
      setTimeout(openCrm, openedAsOfflineFallback() ? 0 : 400);
    }

    if (Network && Network.addListener) {
      Network.addListener("networkStatusChange", function (status) {
        setOfflineBanner(!status.connected);
        if (status.connected) reconnect();
        else setStatus(t.offline);
      });
    }

    if (App && App.addListener) {
      App.addListener("backButton", function () {
        if (App.minimizeApp) App.minimizeApp();
      });
    }
  }

  boot();
})();
