# ScalePoint CRM release keep rules.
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
