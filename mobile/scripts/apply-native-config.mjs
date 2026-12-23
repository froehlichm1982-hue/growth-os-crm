
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ssoJs = readFileSync(join(root, 'www/js/mobile-sso.js'), 'utf8');
const bridgeJs = `${ssoJs}\n${readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8')}`;

function writeIfChanged(path, contents) {
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path) && readFileSync(path, 'utf8') === contents) return;
  writeFileSync(path, contents);
}

function patchAndroid() {
  const manifestPath = join(root, 'android/app/src/main/AndroidManifest.xml');
  if (!existsSync(manifestPath)) {
    console.log('android project not generated yet; skip Android patches');
    return;
  }

  let manifest = readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android.permission.POST_NOTIFICATIONS')) {
    manifest = manifest.replace(
      '</manifest>',
      '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>',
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
  writeIfChanged(manifestPath, manifest);

  const mainActivityPath = join(
    root,
    'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java',
  );
  writeIfChanged(
    mainActivityPath,
    `package com.scalepointventures.crm;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final String NATIVE_BRIDGE_JS = ${JSON.stringify(bridgeJs)};

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge == null) {
            return;
        }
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

    private void injectNativeBridge(WebView webView) {
        if (webView == null) {
            return;
        }
        webView.post(() -> webView.evaluateJavascript(NATIVE_BRIDGE_JS, null));
    }
}
`,
  );

  const colorsPath = join(root, 'android/app/src/main/res/values/colors.xml');
  if (existsSync(colorsPath)) {
    let colors = readFileSync(colorsPath, 'utf8');
    if (!colors.includes('growth_os_navy')) {
      colors = colors.replace(
        '</resources>',
        '    <color name="growth_os_navy">#111E32</color>\n    <color name="growth_os_teal">#469189</color>\n</resources>',
      );
      writeIfChanged(colorsPath, colors);
    }
  }

  const iconSrc = join(root, 'resources/icon.png');
  const splashSrc = join(root, 'resources/splash.png');
  const mipmap = join(root, 'android/app/src/main/res/mipmap-xxxhdpi');
  mkdirSync(mipmap, { recursive: true });
  if (existsSync(iconSrc)) {
    copyFileSync(iconSrc, join(mipmap, 'ic_launcher.png'));
    copyFileSync(iconSrc, join(mipmap, 'ic_launcher_round.png'));
    copyFileSync(iconSrc, join(mipmap, 'ic_launcher_foreground.png'));
  }
  const drawable = join(root, 'android/app/src/main/res/drawable');
  mkdirSync(drawable, { recursive: true });
  if (existsSync(splashSrc)) {
    copyFileSync(splashSrc, join(drawable, 'splash.png'));
  }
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

@objc(GrowthOsBridgeViewController)
class GrowthOsBridgeViewController: CAPBridgeViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        injectNativeBridge()
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        injectNativeBridge()
    }

    private func injectNativeBridge() {
        guard let webView = self.webView else { return }
        let source = Self.nativeBridgeSource
        let script = WKUserScript(source: source, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        webView.configuration.userContentController.addUserScript(script)
        webView.evaluateJavaScript(source, completionHandler: nil)
        webView.backgroundColor = UIColor(red: 17.0/255.0, green: 30.0/255.0, blue: 50.0/255.0, alpha: 1.0)
        webView.isOpaque = false
    }

    private static let nativeBridgeSource: String = ${JSON.stringify(bridgeJs)}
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
    writeIfChanged(pbxPath, pbx);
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
console.log('native config applied');
