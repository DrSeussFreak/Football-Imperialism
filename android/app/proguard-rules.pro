# Keep WebView @JavascriptInterface methods for release / Play Store AAB builds
-keepclassmembers class com.gridironempire.footballimperialism.MainActivity$AndroidNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
