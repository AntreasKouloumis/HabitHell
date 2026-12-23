-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
# Google's code scanner finds its parts by name; without their constructors, tapping Connect PC crashes
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
