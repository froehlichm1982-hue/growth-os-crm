
import type { CapacitorConfig } from '@capacitor/cli';

const DEFAULT_SERVER_URL = 'https://crm.scalepoint-ventures.com';

const serverUrl = (
  process.env.GROWTH_OS_CRM_URL ||
  process.env.CAPACITOR_SERVER_URL ||
  DEFAULT_SERVER_URL
).replace(/\/$/, '');

const allowNavigation = [
  'crm.scalepoint-ventures.com',
  '*.crm.scalepoint-ventures.com',
  'portal.scalepoint-ventures.com',
  '*.portal.scalepoint-ventures.com',
  'sign.scalepoint-ventures.com',
];

function readPublicKey(name: string): string {
  const value = String(process.env[name] || '').trim();
  if (!value) return '';
  if (/placeholder|your[_-]?api|changeme|todo/i.test(value)) return '';
  return value;
}

const extraHost = (() => {
  try {
    return new URL(serverUrl).hostname;
  } catch {
    return '';
  }
})();

if (extraHost && !allowNavigation.includes(extraHost)) {
  allowNavigation.push(extraHost);
  if (!extraHost.startsWith('*.')) {
    allowNavigation.push(`*.${extraHost}`);
  }
}

const config: CapacitorConfig = {
  appId: 'com.scalepointventures.crm',
  appName: 'ScalePoint CRM',
  webDir: 'www',
  backgroundColor: '#111E32',
  loggingBehavior: 'none',
  appendUserAgent: 'GrowthOSCRMNative/1.0',
  server: {
    url: serverUrl,
    cleartext: false,
    androidScheme: 'https',
    iosScheme: 'capacitor',
    allowNavigation,
    errorPath: 'index.html',
  },
  android: {
    backgroundColor: '#111E32',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    adjustMarginsForEdgeToEdge: 'force',
  },
  ios: {
    backgroundColor: '#111E32',
    contentInset: 'automatic',
    preferredContentMode: 'mobile',
    limitsNavigationsToAppBoundDomains: false,
    scrollEnabled: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: false,
      backgroundColor: '#111E32',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#F5F5F0',
      overlaysWebView: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    Purchases: {
      androidApiKey: readPublicKey('REVENUECAT_ANDROID_KEY'),
      iosApiKey: readPublicKey('REVENUECAT_IOS_KEY'),
    },
  },
};

export default config;
