
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  copyFileSync,
  renameSync,
  unlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ssoJs = readFileSync(join(root, 'www/js/mobile-sso.js'), 'utf8');
const reviewJs = readFileSync(join(root, 'www/js/in-app-review.js'), 'utf8');
const billingJs = readFileSync(join(root, 'www/js/billing-bridge.js'), 'utf8');
const prefsJs = readFileSync(join(root, 'www/js/app-preferences.js'), 'utf8');
const bottomNavJs = readFileSync(join(root, 'www/js/bottom-nav.js'), 'utf8');
const workspaceJs = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const nativeModeCss = readFileSync(join(root, 'www/css/native-mode.css'), 'utf8');

function readPublicKey(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) return '';
  if (/placeholder|your[_-]?api|changeme|todo/i.test(value)) return '';
  return value;
}

const revenueCatBootstrap = `(function(){try{window.SPV_REVENUECAT_ANDROID_KEY=${JSON.stringify(readPublicKey('REVENUECAT_ANDROID_KEY'))};window.SPV_REVENUECAT_IOS_KEY=${JSON.stringify(readPublicKey('REVENUECAT_IOS_KEY'))};}catch(e){}})();`;
const nativeCssBootstrap = `(function(){try{var css=${JSON.stringify(nativeModeCss)};var root=document.head||document.documentElement;if(!root)return;var style=document.getElementById("spv-native-mode-css");if(!style){style=document.createElement("style");style.id="spv-native-mode-css";root.appendChild(style);}if(style.textContent!==css)style.textContent=css;}catch(e){}})();`;
const bridgeJs = `${revenueCatBootstrap}\n${nativeCssBootstrap}\n${ssoJs}\n${reviewJs}\n${billingJs}\n${prefsJs}\n${bottomNavJs}\n${workspaceJs}\n${readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8')}`;

const APP_DISPLAY_NAME = 'ScalePoint CRM';
const LAUNCHER_LABEL = 'SPV CRM';
const APP_VERSION_NAME = '1.5.1';
const IOS_BUILD_NUMBER = String(process.env.IOS_BUILD_NUMBER || '3');
const siwaFlagMatch = ssoJs.match(/var SIWA_ENABLED = (true|false);/);
if (!siwaFlagMatch) throw new Error('www/js/mobile-sso.js is missing the SIWA_ENABLED feature flag');
const SIWA_ENABLED = siwaFlagMatch[1] === 'true';
const IOS_DEPLOYMENT_TARGET = '15.0';
const PROGUARD_RULES = `# ScalePoint CRM release keep rules.
# Conservative: Capacitor discovers plugins and WebView bridges by class name.

-keepattributes *Annotation*
-keepattributes Signature
-keepattributes InnerClasses
-keepattributes EnclosingMethod
-keepattributes JavascriptInterface
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Capacitor runtime and plugin annotations
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep public class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.Permission <methods>;
}

# Official Capacitor plugins used by this app
-keep class com.capacitorjs.plugins.** { *; }

# Community and RevenueCat plugins
-keep class com.getcapacitor.community.** { *; }
-keep class com.getcapacitor.community.inappreview.** { *; }
-keep class com.revenuecat.purchases.** { *; }
-keep class com.revenuecat.purchases.capacitor.** { *; }
-dontwarn com.revenuecat.**

# App activity and WebView bridge
-keep class com.scalepointventures.crm.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class * extends android.webkit.WebViewClient {
    public *;
}

# Cordova compatibility layer shipped by Capacitor
-keep public class * extends org.apache.cordova.* {
    public <methods>;
    public <fields>;
}
`;
const STATUS_BAR_COLOR = '#F5F5F0';
const SPLASH_BACKGROUND = '#111E32';
const ICON_BACKGROUND = '#0A1628';
const MIPMAP_BUCKETS = [
  { dir: 'mipmap-mdpi', launcher: 48, foreground: 108 },
  { dir: 'mipmap-hdpi', launcher: 72, foreground: 162 },
  { dir: 'mipmap-xhdpi', launcher: 96, foreground: 216 },
  { dir: 'mipmap-xxhdpi', launcher: 144, foreground: 324 },
  { dir: 'mipmap-xxxhdpi', launcher: 192, foreground: 432 },
];

const ANDROID_COMPILE_SDK = 36;
const ANDROID_TARGET_SDK = 36;
const ANDROID_MIN_SDK = 24;
const ANDROID_BROWSER_QUERIES = `    <queries>
        <intent>
            <action android:name="android.support.customtabs.action.CustomTabsService" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <category android:name="android.intent.category.BROWSABLE" />
            <data android:scheme="https" />
        </intent>
    </queries>
`;
const ANDROID_AGP_VERSION = '8.9.1';
const ANDROID_GRADLE_VERSION = '8.11.1';

function patchCapacitorPurchasesConfig() {
  const androidApiKey = readPublicKey('REVENUECAT_ANDROID_KEY');
  const iosApiKey = readPublicKey('REVENUECAT_IOS_KEY');
  const paths = [
    join(root, 'android/app/src/main/assets/capacitor.config.json'),
    join(root, 'ios/App/App/capacitor.config.json'),
  ];
  for (const configPath of paths) {
    if (!existsSync(configPath)) continue;
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(configPath, 'utf8'));
    } catch {
      continue;
    }
    parsed.plugins = parsed.plugins || {};
    parsed.plugins.Purchases = {
      ...(parsed.plugins.Purchases || {}),
      androidApiKey,
      iosApiKey,
    };
    writeIfChanged(configPath, `${JSON.stringify(parsed, null, '\t')}\n`);
  }
}

function writeAtomically(path, contents) {
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, contents);
  renameSync(tmp, path);
}

function writeIfChanged(path, contents) {
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path) && readFileSync(path, 'utf8') === contents) return;
  writeAtomically(path, contents);
}

const JAVA_STRING_CHUNK_BYTES = 30000;

function javaStringLiteral(value) {
  return JSON.stringify(value);
}

function javaUtf8Length(value) {
  return Buffer.byteLength(value, 'utf8');
}

function javaStringExpression(value) {
  const chunks = [];
  let current = '';
  for (const line of value.split(/(?<=\n)/)) {
    if (current && javaUtf8Length(current) + javaUtf8Length(line) > JAVA_STRING_CHUNK_BYTES) {
      chunks.push(current);
      current = '';
    }
    if (javaUtf8Length(line) > JAVA_STRING_CHUNK_BYTES) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      let piece = '';
      for (const char of line) {
        if (piece && javaUtf8Length(piece) + javaUtf8Length(char) > JAVA_STRING_CHUNK_BYTES) {
          chunks.push(piece);
          piece = '';
        }
        piece += char;
      }
      current = piece;
      continue;
    }
    current += line;
  }
  if (current) chunks.push(current);
  if (chunks.length === 0) chunks.push('');
  return chunks;
}

function javaBridgeInitializer(value) {
  const chunks = javaStringExpression(value);
  const appends = chunks
    .map((chunk) => `        builder.append(${javaStringLiteral(chunk)});`)
    .join('\n');
  return `private static final String NATIVE_BRIDGE_JS;

    static {
        StringBuilder builder = new StringBuilder(${javaUtf8Length(value) + 16});
${appends}
        NATIVE_BRIDGE_JS = builder.toString();
    }`;
}

function copyIfDifferent(src, dest) {
  if (!existsSync(src) || src === dest) return;
  mkdirSync(dirname(dest), { recursive: true });
  if (existsSync(dest) && readFileSync(src).equals(readFileSync(dest))) return;
  const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
  copyFileSync(src, tmp);
  try {
    renameSync(tmp, dest);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {}
    throw error;
  }
}

function replaceGradleInt(contents, key, value) {
  const pattern = new RegExp(`(${key}\\s*=\\s*)\\d+`);
  if (!pattern.test(contents)) {
    throw new Error(`android gradle is missing ${key}`);
  }
  return contents.replace(pattern, `$1${value}`);
}

function resolveAndroidVersionCode() {
  const raw = process.env.ANDROID_VERSION_CODE || process.env.GITHUB_RUN_NUMBER || '';
  if (!raw) return null;
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new Error(`ANDROID_VERSION_CODE must be a positive integer, got ${raw}`);
  }
  const value = Number(raw);
  if (value > 2100000000) {
    throw new Error(`ANDROID_VERSION_CODE ${value} exceeds the Play maximum`);
  }
  return value;
}

function patchAndroidGradle() {
  const variablesPath = join(root, 'android/variables.gradle');
  if (!existsSync(variablesPath)) {
    console.log('android project not generated yet; skip Android Gradle patches');
    return;
  }

  let variables = readFileSync(variablesPath, 'utf8');
  variables = replaceGradleInt(variables, 'minSdkVersion', ANDROID_MIN_SDK);
  variables = replaceGradleInt(variables, 'compileSdkVersion', ANDROID_COMPILE_SDK);
  variables = replaceGradleInt(variables, 'targetSdkVersion', ANDROID_TARGET_SDK);
  writeIfChanged(variablesPath, variables);

  const rootGradlePath = join(root, 'android/build.gradle');
  if (existsSync(rootGradlePath)) {
    let rootGradle = readFileSync(rootGradlePath, 'utf8');
    rootGradle = rootGradle.replace(
      /com\.android\.tools\.build:gradle:[0-9.]+/,
      `com.android.tools.build:gradle:${ANDROID_AGP_VERSION}`,
    );
    writeIfChanged(rootGradlePath, rootGradle);
  }

  const wrapperPath = join(root, 'android/gradle/wrapper/gradle-wrapper.properties');
  if (existsSync(wrapperPath)) {
    let wrapper = readFileSync(wrapperPath, 'utf8');
    wrapper = wrapper.replace(
      /gradle-[0-9.]+-(all|bin)\.zip/,
      `gradle-${ANDROID_GRADLE_VERSION}-$1.zip`,
    );
    writeIfChanged(wrapperPath, wrapper);
  }

  const appGradlePath = join(root, 'android/app/build.gradle');
  if (existsSync(appGradlePath)) {
    let appGradle = readFileSync(appGradlePath, 'utf8');
    if (!appGradle.includes('System.getenv("ANDROID_VERSION_CODE")')) {
      appGradle = appGradle.replace(
        /versionCode\s+\d+/,
        'versionCode(((System.getenv("ANDROID_VERSION_CODE") ?: System.getenv("GITHUB_RUN_NUMBER") ?: "1") as Integer))',
      );
    }
    if (
      !appGradle.includes('System.getenv("ANDROID_VERSION_CODE")') &&
      !appGradle.includes('System.getenv("GITHUB_RUN_NUMBER")')
    ) {
      throw new Error('android/app/build.gradle is missing a versionCode assignment');
    }
    if (/versionName\s+"[^"]*"/.test(appGradle)) {
      appGradle = appGradle.replace(/versionName\s+"[^"]*"/, `versionName "${APP_VERSION_NAME}"`);
    } else {
      throw new Error('android/app/build.gradle is missing a versionName assignment');
    }
    appGradle = appGradle.replace(/minifyEnabled\s+(true|false)/, 'minifyEnabled true');
    if (!/minifyEnabled\s+true/.test(appGradle)) {
      throw new Error('android/app/build.gradle is missing minifyEnabled');
    }
    if (/shrinkResources\s+(true|false)/.test(appGradle)) {
      appGradle = appGradle.replace(/shrinkResources\s+(true|false)/, 'shrinkResources true');
    } else {
      appGradle = appGradle.replace(
        /minifyEnabled true/,
        'minifyEnabled true\n            shrinkResources true',
      );
    }
    resolveAndroidVersionCode();
    writeIfChanged(appGradlePath, appGradle);
  }

  const proguardPath = join(root, 'android/app/proguard-rules.pro');
  writeIfChanged(proguardPath, PROGUARD_RULES);
}

function androidAppLinkFilter(host, pathPrefix) {
  return `            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="${host}" android:pathPrefix="${pathPrefix}" />
            </intent-filter>`;
}

function ensureAndroidAppLinkFilters(manifest) {
  const required = [
    ['crm.scalepoint-ventures.com', '/verify'],
    ['crm.scalepoint-ventures.com', '/auth/google/redirect'],
    ['app.crm.scalepoint-ventures.com', '/verify'],
    ['*.crm.scalepoint-ventures.com', '/verify'],
    ['*.crm.scalepoint-ventures.com', '/auth/google/redirect'],
    ...(SIWA_ENABLED ? [
      ['crm.scalepoint-ventures.com', '/auth/apple/redirect'],
      ['app.crm.scalepoint-ventures.com', '/auth/apple/redirect'],
      ['*.crm.scalepoint-ventures.com', '/auth/apple/redirect'],
    ] : []),
  ];
  let next = manifest;
  if (!SIWA_ENABLED) {
    // The Apple redirect endpoint is not available until Sign in with Apple is enabled.
    next = next.replace(/[ \t]*<intent-filter\b[^>]*>[\s\S]*?<\/intent-filter>\r?\n?/g, (filter) =>
      filter.includes('android:pathPrefix="/auth/apple/redirect"') ? '' : filter
    );
  }
  for (const [host, pathPrefix] of required) {
    const needle = `android:host="${host}" android:pathPrefix="${pathPrefix}"`;
    if (next.includes(needle) && next.includes('android:autoVerify="true"')) {
      const hostPathPresent = next.includes(needle);
      if (hostPathPresent) continue;
    }
    if (next.includes(needle)) continue;
    next = next.replace('</activity>', `${androidAppLinkFilter(host, pathPrefix)}\n        </activity>`);
  }
  if (!next.includes('android:pathPrefix="/verify"')) {
    next = next.replace(
      '</activity>',
      `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:pathPrefix="/verify" />
            </intent-filter>
        </activity>`,
    );
  }
  return next;
}

function patchAndroid() {
  const manifestPath = join(root, 'android/app/src/main/AndroidManifest.xml');
  if (!existsSync(manifestPath)) {
    console.log('android project not generated yet; skip Android patches');
    return;
  }

  patchAndroidGradle();

  let manifest = readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android.permission.POST_NOTIFICATIONS')) {
    manifest = manifest.replace(
      '</manifest>',
      '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>',
    );
  }
  if (!manifest.includes('android.permission.ACCESS_NETWORK_STATE')) {
    manifest = manifest.replace(
      '</manifest>',
      '    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />\n</manifest>',
    );
  }
  manifest = manifest.replaceAll('android:scheme="growthoscrm"', 'android:scheme="spvcrm"');
  if (!manifest.includes('android:scheme="spvcrm"')) {
    manifest = manifest.replace(
      '</activity>',
      `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="spvcrm" />
            </intent-filter>
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="crm.scalepoint-ventures.com" />
            </intent-filter>
        </activity>`,
    );
  }
  if (
    !manifest.includes('<queries>') ||
    !manifest.includes('android.support.customtabs.action.CustomTabsService') ||
    !/android:scheme="https"\s*\/>/.test(manifest)
  ) {
    manifest = manifest.replace(/\s*<queries>[\s\S]*?<\/queries>\s*/g, '\n');
    manifest = manifest.replace('</manifest>', `${ANDROID_BROWSER_QUERIES}</manifest>`);
  }
  if (!manifest.includes('android:pathPrefix="/mobile/auth-return"')) {
    manifest = manifest.replace(
      '</activity>',
      `            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="crm.scalepoint-ventures.com" android:pathPrefix="/mobile/auth-return" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="spvcrm" android:host="auth-return" />
            </intent-filter>
        </activity>`,
    );
  }
  manifest = ensureAndroidAppLinkFilters(manifest);
  writeIfChanged(manifestPath, manifest);

  const mainActivityPath = join(
    root,
    'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java',
  );
  writeIfChanged(
    mainActivityPath,
    `package com.scalepointventures.crm;

import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.WebViewListener;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final boolean SIGN_IN_WITH_APPLE_ENABLED = ${SIWA_ENABLED};
    ${javaBridgeInitializer(bridgeJs)}

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyReadableStatusBar();
        if (this.bridge == null) {
            return;
        }
        installSessionBridge();
        installSsoWebViewClient();
        this.bridge.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                injectNativeBridge(webView);
            }

            @Override
            public void onPageStarted(WebView webView) {
                injectNativeBridge(webView);
            }
        });
        injectNativeBridge(this.bridge.getWebView());
    }

    @Override
    public void onResume() {
        super.onResume();
        applyReadableStatusBar();
    }

    private void applyReadableStatusBar() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        window.setStatusBarColor(Color.parseColor("${STATUS_BAR_COLOR}"));
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(true);
    }

    private void installSsoWebViewClient() {
        this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request != null && request.getUrl() != null && interceptSsoUrl(view, request.getUrl().toString())) {
                    return true;
                }
                return super.shouldOverrideUrlLoading(view, request);
            }

            @Deprecated
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (interceptSsoUrl(view, url)) {
                    return true;
                }
                return super.shouldOverrideUrlLoading(view, url);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                int errorCode = error != null ? error.getErrorCode() : 0;
                boolean mainFrame = request != null && request.isForMainFrame();
                if (mainFrame && shouldShowOfflineFallback(errorCode)) {
                    loadOfflineFallback(view);
                    return;
                }
                super.onReceivedError(view, request, error);
            }

            @Deprecated
            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                if (shouldShowOfflineFallback(errorCode)) {
                    loadOfflineFallback(view);
                    return;
                }
                super.onReceivedError(view, errorCode, description, failingUrl);
            }
        });
    }

    private boolean isNetworkConnected() {
        try {
            ConnectivityManager manager = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (manager == null) {
                return true;
            }
            Network network = manager.getActiveNetwork();
            if (network == null) {
                return false;
            }
            NetworkCapabilities capabilities = manager.getNetworkCapabilities(network);
            return capabilities != null && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception ignored) {
            return true;
        }
    }

    private boolean shouldShowOfflineFallback(int errorCode) {
        if (!isNetworkConnected()) {
            return true;
        }
        if (
            errorCode == WebViewClient.ERROR_HOST_LOOKUP ||
            errorCode == WebViewClient.ERROR_CONNECT ||
            errorCode == WebViewClient.ERROR_TIMEOUT
        ) {
            return true;
        }
        try {
            int disconnected = WebViewClient.class.getField("ERROR_INTERNET_DISCONNECTED").getInt(null);
            return errorCode == disconnected;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void loadOfflineFallback(WebView view) {
        if (view == null) {
            return;
        }
        String current = view.getUrl() == null ? "" : view.getUrl();
        if (current.contains("index.html") && current.contains("offline=1")) {
            return;
        }
        view.stopLoading();
        view.loadUrl("file:///android_asset/public/index.html?offline=1");
    }

    private boolean interceptSsoUrl(WebView webView, String url) {
        if (!isSsoNavigation(url)) {
            return false;
        }
        if (!SIGN_IN_WITH_APPLE_ENABLED && url != null) {
            Uri ssoUri = Uri.parse(url);
            String ssoHost = ssoUri.getHost() == null ? "" : ssoUri.getHost().toLowerCase();
            String ssoPath = ssoUri.getPath() == null ? "" : ssoUri.getPath().replaceAll("/+$", "");
            if ("appleid.apple.com".equals(ssoHost) ||
                ("crm.scalepoint-ventures.com".equals(ssoHost) || ssoHost.endsWith(".crm.scalepoint-ventures.com")) && "/auth/apple".equals(ssoPath)) {
                return true;
            }
        }
        injectNativeBridge(webView);
        String quoted = JSONObject.quote(url == null ? "" : url);
        String script =
            "window.SPVMobileSso && window.SPVMobileSso.interceptSsoNavigation(" + quoted + ")";
        if (webView != null) {
            webView.evaluateJavascript(script, null);
        }
        return true;
    }

    private boolean isSsoNavigation(String rawUrl) {
        if (rawUrl == null || rawUrl.isEmpty()) {
            return false;
        }
        try {
            Uri uri = Uri.parse(rawUrl);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
            String path = uri.getPath() == null ? "" : uri.getPath().replaceAll("/+$", "");
            if ("accounts.google.com".equals(host) || "appleid.apple.com".equals(host)) {
                return true;
            }
            boolean crmHost =
                "crm.scalepoint-ventures.com".equals(host) ||
                host.endsWith(".crm.scalepoint-ventures.com");
            return crmHost && ("/auth/google".equals(path) || "/auth/apple".equals(path));
        } catch (Exception ignored) {
            return false;
        }
    }

    private void installSessionBridge() {
        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        this.bridge.getWebView().addJavascriptInterface(new SessionBridge(), "GrowthOsSession");
    }

    private void injectNativeBridge(WebView webView) {
        if (webView == null) {
            return;
        }
        webView.post(() -> webView.evaluateJavascript(NATIVE_BRIDGE_JS, null));
    }

    private void clearSessionCookies(final String callbackId) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                final WebView webView =
                    MainActivity.this.bridge != null ? MainActivity.this.bridge.getWebView() : null;
                final CookieManager cookieManager = CookieManager.getInstance();
                cookieManager.removeAllCookies(new ValueCallback<Boolean>() {
                    @Override
                    public void onReceiveValue(Boolean value) {
                        cookieManager.flush();
                        try {
                            WebStorage.getInstance().deleteAllData();
                        } catch (Exception ignored) {
                        }
                        if (webView != null) {
                            try {
                                webView.clearCache(true);
                            } catch (Exception ignored) {
                            }
                            String quoted = JSONObject.quote(callbackId == null ? "" : callbackId);
                            webView.evaluateJavascript(
                                "window.__SPV_NATIVE_SESSION_CLEARED && window.__SPV_NATIVE_SESSION_CLEARED(" + quoted + ")",
                                null
                            );
                        }
                    }
                });
            }
        });
    }

    public class SessionBridge {
        @JavascriptInterface
        public void clearSessionCookies(String callbackId) {
            MainActivity.this.clearSessionCookies(callbackId);
        }

        @JavascriptInterface
        public void clearSessionCookies() {
            MainActivity.this.clearSessionCookies("");
        }

        @JavascriptInterface
        public void signOutNative(String callbackId) {
            MainActivity.this.clearSessionCookies(callbackId);
        }

        @JavascriptInterface
        public void signOutNative() {
            MainActivity.this.clearSessionCookies("");
        }
    }
}
`,
  );

  const stringsPath = join(root, 'android/app/src/main/res/values/strings.xml');
  if (existsSync(stringsPath)) {
    let strings = readFileSync(stringsPath, 'utf8');
    strings = strings.replace(
      /<string name="app_name">[^<]*<\/string>/,
      `<string name="app_name">${LAUNCHER_LABEL}</string>`,
    );
    strings = strings.replace(
      /<string name="title_activity_main">[^<]*<\/string>/,
      `<string name="title_activity_main">${LAUNCHER_LABEL}</string>`,
    );
    writeIfChanged(stringsPath, strings);
  }

  writeIfChanged(
    join(root, 'android/app/src/main/res/values/colors.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#111E32</color>
    <color name="colorPrimaryDark">${STATUS_BAR_COLOR}</color>
    <color name="colorAccent">#469189</color>
    <color name="growth_os_navy">#111E32</color>
    <color name="growth_os_teal">#469189</color>
    <color name="growth_os_status_bar">${STATUS_BAR_COLOR}</color>
    <color name="growth_os_splash">${SPLASH_BACKGROUND}</color>
</resources>
`,
  );

  writeIfChanged(
    join(root, 'android/app/src/main/res/values/ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${ICON_BACKGROUND}</color>
</resources>
`,
  );

  writeIfChanged(
    join(root, 'android/app/src/main/res/values/styles.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>

    <!-- Base application theme. -->
    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
        <item name="android:statusBarColor">@color/growth_os_status_bar</item>
        <item name="android:windowLightStatusBar">true</item>
        <item name="android:navigationBarColor">@color/growth_os_status_bar</item>
        <item name="android:windowLightNavigationBar">true</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
        <item name="android:statusBarColor">@color/growth_os_status_bar</item>
        <item name="android:windowLightStatusBar">true</item>
        <item name="android:navigationBarColor">@color/growth_os_status_bar</item>
        <item name="android:windowLightNavigationBar">true</item>
    </style>


    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@drawable/splash</item>
        <item name="android:statusBarColor">@color/growth_os_splash</item>
        <item name="android:windowLightStatusBar">false</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>
`,
  );

  writeIfChanged(
    join(root, 'android/app/src/main/res/values-v31/styles.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@drawable/splash</item>
        <item name="windowSplashScreenBackground">@color/growth_os_splash</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>
        <item name="windowSplashScreenIconBackgroundColor">@color/growth_os_splash</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
        <item name="android:statusBarColor">@color/growth_os_splash</item>
        <item name="android:windowLightStatusBar">false</item>
    </style>
</resources>
`,
  );

  copyAndroidBrandAssets();
}

function walkFiles(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walkFiles(full, acc);
    else acc.push(full);
  }
  return acc;
}

function copyAndroidBrandAssets() {
  const splashSrc = join(root, 'resources/splash.png');
  const splashIconSrc = existsSync(join(root, 'resources/splash-icon.png'))
    ? join(root, 'resources/splash-icon.png')
    : join(root, 'www/assets/mark.png');
  const resRoot = join(root, 'android/app/src/main/res');
  const drawable = join(resRoot, 'drawable');
  mkdirSync(drawable, { recursive: true });

  copyIfDifferent(splashSrc, join(drawable, 'splash.png'));
  copyIfDifferent(splashIconSrc, join(drawable, 'splash_icon.png'));
  copyIfDifferent(splashIconSrc, join(root, 'resources/splash-icon.png'));

  for (const file of walkFiles(resRoot)) {
    if (file.endsWith('/splash.png')) {
      copyIfDifferent(splashSrc, file);
    }
  }

  for (const bucket of MIPMAP_BUCKETS) {
    const generatedDir = join(root, 'resources/android', bucket.dir);
    const destDir = join(resRoot, bucket.dir);
    mkdirSync(destDir, { recursive: true });
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      const generated = join(generatedDir, name);
      const fallback = join(destDir, name);
      if (existsSync(generated)) {
        copyIfDifferent(generated, fallback);
      } else if (!existsSync(fallback)) {
        throw new Error(`missing density icon ${bucket.dir}/${name}`);
      }
    }
  }

  writeIfChanged(
    join(resRoot, 'drawable/ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="${ICON_BACKGROUND}" />
</shape>
`,
  );
}

function addSwiftFileToPbx(pbx) {
  if (pbx.includes('GrowthOsBridgeViewController.swift')) return pbx;

  const fileRef = 'A1B2C3D41E2F000100000002';
  const buildRef = 'A1B2C3D41E2F000100000001';

  pbx = pbx.replace(
    '/* Begin PBXBuildFile section */',
    `/* Begin PBXBuildFile section */
		${buildRef} /* GrowthOsBridgeViewController.swift in Sources */ = {isa = PBXBuildFile; fileRef = ${fileRef} /* GrowthOsBridgeViewController.swift */; };`,
  );
  pbx = pbx.replace(
    '/* Begin PBXFileReference section */',
    `/* Begin PBXFileReference section */
		${fileRef} /* GrowthOsBridgeViewController.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = GrowthOsBridgeViewController.swift; sourceTree = "<group>"; };`,
  );
  pbx = pbx.replace(
    '/* AppDelegate.swift */,',
    `/* AppDelegate.swift */,
				${fileRef} /* GrowthOsBridgeViewController.swift */,`,
  );
  pbx = pbx.replace(
    '/* AppDelegate.swift in Sources */,',
    `/* AppDelegate.swift in Sources */,
				${buildRef} /* GrowthOsBridgeViewController.swift in Sources */,`,
  );
  return pbx;
}

function patchIos() {
  const infoPath = join(root, 'ios/App/App/Info.plist');
  if (!existsSync(infoPath)) {
    console.log('ios project not generated yet; skip iOS patches');
    return;
  }

  let info = readFileSync(infoPath, 'utf8');
  info = info.replaceAll('growthoscrm', 'spvcrm');
  info = info.replace(
    /<key>CFBundleDisplayName<\/key>\s*<string>[^<]*<\/string>/,
    `<key>CFBundleDisplayName</key>\n\t<string>${LAUNCHER_LABEL}</string>`,
  );
  info = info.replace(
    /<key>CFBundleName<\/key>\s*<string>[^<]*<\/string>/,
    `<key>CFBundleName</key>\n\t<string>${APP_DISPLAY_NAME}</string>`,
  );
  info = info.replace(
    /<key>CFBundleShortVersionString<\/key>\s*<string>[^<]*<\/string>/,
    `<key>CFBundleShortVersionString</key>\n\t<string>${APP_VERSION_NAME}</string>`,
  );
  if (!info.includes('spvcrm')) {
    info = info.replace(
      '</dict>\n</plist>',
      `	<key>CFBundleURLTypes</key>
	<array>
		<dict>
			<key>CFBundleURLName</key>
			<string>com.scalepointventures.crm</string>
			<key>CFBundleURLSchemes</key>
			<array>
				<string>spvcrm</string>
			</array>
		</dict>
	</array>
	<key>UIViewControllerBasedStatusBarAppearance</key>
	<true/>
</dict>
</plist>`,
    );
  }
  writeIfChanged(infoPath, info);

  const vcPath = join(root, 'ios/App/App/GrowthOsBridgeViewController.swift');
  writeIfChanged(
    vcPath,
    `import UIKit
import Capacitor
import WebKit
import AuthenticationServices
import CryptoKit

@objc(GrowthOsBridgeViewController)
class GrowthOsBridgeViewController: CAPBridgeViewController, WKScriptMessageHandler, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private var ssoNavigationProxy: SsoNavigationProxy?
    private var didInstallUserScript = false
    private var didInstallSessionHandler = false
    private let signInWithAppleEnabled = ${SIWA_ENABLED}
    private var pendingAppleCallbackId: String?

    override func viewDidLoad() {
        super.viewDidLoad()
        injectNativeBridge()
        installSsoNavigationProxy()
        installSessionBridge()
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        injectNativeBridge()
        installSsoNavigationProxy()
        installSessionBridge()
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        return .darkContent
    }

    private func injectNativeBridge() {
        guard let webView = self.webView else { return }
        let source = Self.nativeBridgeSource
        if !didInstallUserScript {
            let script = WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
            webView.configuration.userContentController.addUserScript(script)
            didInstallUserScript = true
        }
        webView.evaluateJavaScript(source, completionHandler: nil)
        webView.backgroundColor = UIColor(red: 245.0/255.0, green: 245.0/255.0, blue: 240.0/255.0, alpha: 1.0)
        webView.isOpaque = false
        setNeedsStatusBarAppearanceUpdate()
    }

    private func installSessionBridge() {
        guard let webView = self.webView else { return }
        if didInstallSessionHandler {
            return
        }
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "GrowthOsSession")
        webView.configuration.userContentController.add(self, name: "GrowthOsSession")
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "spvAppleSignIn")
        if signInWithAppleEnabled {
            webView.configuration.userContentController.add(self, name: "spvAppleSignIn")
        }
        didInstallSessionHandler = true
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "spvAppleSignIn" {
            handleAppleSignInMessage(message.body)
            return
        }
        guard message.name == "GrowthOsSession" else { return }
        var callbackId = ""
        var action = "clearSessionCookies"
        if let body = message.body as? [String: Any] {
            if let value = body["callbackId"] {
                callbackId = String(describing: value)
            }
            if let value = body["action"] {
                action = String(describing: value)
            }
        } else if let body = message.body as? String {
            action = body
        }
        if action != "clearSessionCookies" && action != "signOutNative" {
            return
        }
        clearSessionCookies(callbackId: callbackId)
    }

    @objc func clearSessionCookies() {
        clearSessionCookies(callbackId: "")
    }

    @objc func signOutNative() {
        clearSessionCookies(callbackId: "")
    }

    private func clearSessionCookies(callbackId: String) {
        let dataStore = WKWebsiteDataStore.default()
        dataStore.httpCookieStore.getAllCookies { cookies in
            let group = DispatchGroup()
            for cookie in cookies {
                group.enter()
                dataStore.httpCookieStore.delete(cookie) {
                    group.leave()
                }
            }
            group.notify(queue: .main) {
                dataStore.removeData(
                    ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(),
                    modifiedSince: Date.distantPast
                ) {
                    if let stored = HTTPCookieStorage.shared.cookies {
                        for cookie in stored {
                            HTTPCookieStorage.shared.deleteCookie(cookie)
                        }
                    }
                    HTTPCookieStorage.shared.removeCookies(since: Date.distantPast)
                    self.notifySessionCleared(callbackId: callbackId)
                }
            }
        }
    }

    private func notifySessionCleared(callbackId: String) {
        guard let webView = self.webView else { return }
        let quoted: String
        if let data = try? JSONSerialization.data(withJSONObject: [callbackId], options: []),
           let json = String(data: data, encoding: .utf8) {
            quoted = json
        } else {
            quoted = "[\\"\\"]"
        }
        let script = "window.__SPV_NATIVE_SESSION_CLEARED && window.__SPV_NATIVE_SESSION_CLEARED((\\(quoted))[0])"
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    private func handleAppleSignInMessage(_ rawBody: Any) {
        guard signInWithAppleEnabled else { return }
        var callbackId = ""
        var rawNonce = ""
        if let body = rawBody as? [String: Any] {
            if let value = body["callbackId"] { callbackId = String(describing: value) }
            if let value = body["nonce"] { rawNonce = String(describing: value) }
        }
        pendingAppleCallbackId = callbackId
        let provider = ASAuthorizationAppleIDProvider()
        let request = provider.createRequest()
        request.requestedScopes = [.fullName, .email]
        if !rawNonce.isEmpty, let data = rawNonce.data(using: .utf8) {
            let digest = SHA256.hash(data: data)
            request.nonce = digest.map { String(format: "%02x", $0) }.joined()
        }
        let controller = ASAuthorizationController(authorizationRequests: [request])
        controller.delegate = self
        controller.presentationContextProvider = self
        controller.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return self.view.window ?? ASPresentationAnchor()
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        let callbackId = pendingAppleCallbackId ?? ""
        pendingAppleCallbackId = nil
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential else {
            notifyAppleSignIn(callbackId: callbackId, payload: ["error": "invalid-credential"])
            return
        }
        let identityToken = credential.identityToken.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        let authorizationCode = credential.authorizationCode.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        let fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
            .compactMap { $0 }
            .joined(separator: " ")
        notifyAppleSignIn(callbackId: callbackId, payload: [
            "user": credential.user,
            "email": credential.email ?? "",
            "fullName": fullName,
            "identityToken": identityToken,
            "authorizationCode": authorizationCode,
        ])
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let callbackId = pendingAppleCallbackId ?? ""
        pendingAppleCallbackId = nil
        let nsError = error as NSError
        let message = (nsError.code == ASAuthorizationError.canceled.rawValue) ? "cancelled" : error.localizedDescription
        notifyAppleSignIn(callbackId: callbackId, payload: ["error": message])
    }

    private func notifyAppleSignIn(callbackId: String, payload: [String: String]) {
        guard let webView = self.webView else { return }
        guard
            let cbData = try? JSONSerialization.data(withJSONObject: [callbackId], options: []),
            let cbJson = String(data: cbData, encoding: .utf8),
            let payloadData = try? JSONSerialization.data(withJSONObject: payload, options: []),
            let payloadJson = String(data: payloadData, encoding: .utf8)
        else {
            return
        }
        let script = "window.__SPV_APPLE_SIGNIN_RESULT && window.__SPV_APPLE_SIGNIN_RESULT((\(cbJson))[0], (\(payloadJson)))"
        DispatchQueue.main.async {
            webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    private func installSsoNavigationProxy() {
        guard let webView = self.webView else { return }
        if webView.navigationDelegate is SsoNavigationProxy {
            return
        }
        let proxy = SsoNavigationProxy(owner: self, forwarding: webView.navigationDelegate)
        ssoNavigationProxy = proxy
        webView.navigationDelegate = proxy
    }

    fileprivate func shouldInterceptSso(_ url: URL) -> Bool {
        let host = (url.host ?? "").lowercased()
        let path = url.path.replacingOccurrences(of: "/+$", with: "", options: .regularExpression)
        if host == "accounts.google.com" || host == "appleid.apple.com" {
            return true
        }
        let crmHost = host == "crm.scalepoint-ventures.com" || host.hasSuffix(".crm.scalepoint-ventures.com")
        return crmHost && (path == "/auth/google" || path == "/auth/apple")
    }

    fileprivate func startSsoFromNative(_ url: URL) {
        guard let webView = self.webView else { return }
        let ssoHost = (url.host ?? "").lowercased()
        let ssoPath = url.path.replacingOccurrences(of: "/+$", with: "", options: .regularExpression)
        if !signInWithAppleEnabled && (ssoHost == "appleid.apple.com" || ssoPath == "/auth/apple") {
            return
        }
        let payload: [String: String] = ["url": url.absoluteString]
        guard
            let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
            let json = String(data: data, encoding: .utf8)
        else {
            return
        }
        let script = "window.SPVMobileSso && window.SPVMobileSso.interceptSsoNavigation((\\(json)).url)"
        webView.evaluateJavaScript(Self.nativeBridgeSource, completionHandler: nil)
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    fileprivate func shouldShowOfflineFallback(_ error: Error) -> Bool {
        let nsError = error as NSError
        if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled {
            return false
        }
        let offlineCodes: Set<Int> = [
            NSURLErrorNotConnectedToInternet,
            NSURLErrorTimedOut,
            NSURLErrorCannotFindHost,
            NSURLErrorCannotConnectToHost,
            NSURLErrorNetworkConnectionLost,
            NSURLErrorDNSLookupFailed,
            NSURLErrorInternationalRoamingOff,
            NSURLErrorDataNotAllowed,
        ]
        return nsError.domain == NSURLErrorDomain && offlineCodes.contains(nsError.code)
    }

    fileprivate func loadOfflineShell() {
        guard let webView = self.webView else { return }
        if let current = webView.url?.absoluteString, current.contains("offline=1") {
            return
        }
        if let bundled = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "public") {
            var components = URLComponents(url: bundled, resolvingAgainstBaseURL: false)
            components?.queryItems = [URLQueryItem(name: "offline", value: "1")]
            if let offlineUrl = components?.url {
                webView.loadFileURL(offlineUrl, allowingReadAccessTo: bundled.deletingLastPathComponent())
                return
            }
        }
        if let fallback = URL(string: "capacitor://localhost/index.html?offline=1") {
            webView.load(URLRequest(url: fallback))
        }
    }

    private static let nativeBridgeSource: String = ${JSON.stringify(bridgeJs)}
}

final class SsoNavigationProxy: NSObject, WKNavigationDelegate {
    weak var owner: GrowthOsBridgeViewController?
    weak var forwarding: NSObject?

    init(owner: GrowthOsBridgeViewController, forwarding: WKNavigationDelegate?) {
        self.owner = owner
        self.forwarding = forwarding as? NSObject
        super.init()
    }

    override func responds(to aSelector: Selector!) -> Bool {
        if super.responds(to: aSelector) {
            return true
        }
        return forwarding?.responds(to: aSelector) ?? false
    }

    override func forwardingTarget(for aSelector: Selector!) -> Any? {
        if let forwarding, forwarding.responds(to: aSelector) {
            return forwarding
        }
        return super.forwardingTarget(for: aSelector)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let url = navigationAction.request.url, owner?.shouldInterceptSso(url) == true {
            owner?.startSsoFromNative(url)
            decisionHandler(.cancel)
            return
        }
        if let delegate = forwarding as? WKNavigationDelegate {
            delegate.webView?(webView, decidePolicyFor: navigationAction, decisionHandler: decisionHandler)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if owner?.shouldShowOfflineFallback(error) == true {
            owner?.loadOfflineShell()
            return
        }
        if let delegate = forwarding as? WKNavigationDelegate {
            delegate.webView?(webView, didFailProvisionalNavigation: navigation, withError: error)
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if owner?.shouldShowOfflineFallback(error) == true {
            owner?.loadOfflineShell()
            return
        }
        if let delegate = forwarding as? WKNavigationDelegate {
            delegate.webView?(webView, didFail: navigation, withError: error)
        }
    }
}
`,
  );

  const storyboardPath = join(root, 'ios/App/App/Base.lproj/Main.storyboard');
  if (existsSync(storyboardPath)) {
    let storyboard = readFileSync(storyboardPath, 'utf8');
    storyboard = storyboard.replace(
      'customClass="CAPBridgeViewController"',
      'customClass="GrowthOsBridgeViewController" customModule="App"',
    );
    writeIfChanged(storyboardPath, storyboard);
  }

  writeIfChanged(
    join(root, 'ios/App/App/App.entitlements'),
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>com.apple.developer.associated-domains</key>
	<array>
		<string>applinks:crm.scalepoint-ventures.com</string>
		<string>applinks:*.crm.scalepoint-ventures.com</string>
		<string>webcredentials:crm.scalepoint-ventures.com</string>
	</array>
	<key>com.apple.developer.applesignin</key>
	<array>
		<string>Default</string>
	</array>
</dict>
</plist>
`,
  );

  const pbxPath = join(root, 'ios/App/App.xcodeproj/project.pbxproj');
  if (existsSync(pbxPath)) {
    let pbx = readFileSync(pbxPath, 'utf8');
    pbx = addSwiftFileToPbx(pbx);
    if (!pbx.includes('CODE_SIGN_ENTITLEMENTS')) {
      pbx = pbx.replace(
        /INFOPLIST_FILE = App\/Info.plist;/g,
        'CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n\t\t\t\tINFOPLIST_FILE = App/Info.plist;',
      );
    }
    if (!pbx.includes('App.entitlements')) {
      pbx = pbx.replace(
        '/* Begin PBXFileReference section */',
        `/* Begin PBXFileReference section */
		A1B2C3D41E2F000100000003 /* App.entitlements */ = {isa = PBXFileReference; lastKnownFileType = text.plist.entitlements; path = App.entitlements; sourceTree = "<group>"; };`,
      );
      pbx = pbx.replace(
        '/* Info.plist */,',
        `/* Info.plist */,
				A1B2C3D41E2F000100000003 /* App.entitlements */,`,
      );
    }
    pbx = pbx.replace(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g, 'PRODUCT_BUNDLE_IDENTIFIER = com.scalepointventures.crm;');
    pbx = pbx.replace(
      /IPHONEOS_DEPLOYMENT_TARGET = [^;]+;/g,
      `IPHONEOS_DEPLOYMENT_TARGET = ${IOS_DEPLOYMENT_TARGET};`,
    );
    pbx = pbx.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${APP_VERSION_NAME};`);
    pbx = pbx.replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${IOS_BUILD_NUMBER};`);
    writeIfChanged(pbxPath, pbx);
  }

  const podfilePath = join(root, 'ios/App/Podfile');
  if (existsSync(podfilePath)) {
    let podfile = readFileSync(podfilePath, 'utf8');
    podfile = podfile.replace(/platform :ios, '[^']+'/, `platform :ios, '${IOS_DEPLOYMENT_TARGET}'`);
    writeIfChanged(podfilePath, podfile);
  }

  const iconSrc = join(root, 'resources/icon.png');
  const splashSrc = join(root, 'resources/splash.png');
  const assetIcon = join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  if (existsSync(iconSrc) && existsSync(dirname(assetIcon))) {
    copyFileSync(iconSrc, assetIcon);
  }
  const splashDir = join(root, 'ios/App/App/Assets.xcassets/Splash.imageset');
  if (existsSync(splashSrc) && existsSync(splashDir)) {
    copyFileSync(splashSrc, join(splashDir, 'splash-2732x2732.png'));
    copyFileSync(splashSrc, join(splashDir, 'splash-2732x2732-1.png'));
    copyFileSync(splashSrc, join(splashDir, 'splash-2732x2732-2.png'));
  }
}

patchAndroid();
patchIos();
patchCapacitorPurchasesConfig();
console.log('native config applied');
