# Flutter wrapper & engine
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.** { *; }
-keep class io.flutter.plugins.** { *; }

# Keep MainActivity (FlutterFragmentActivity for local_auth biometrics)
-keep class com.hakku.hakku_mobile.MainActivity { *; }

# Keep flutter_local_notifications & GSON/reflection models
-keep class com.dexterous.** { *; }
-keep class androidx.core.app.** { *; }

# Keep flutter_secure_storage & Google Tink / EncryptedSharedPreferences
-keep class com.it_nomads.fluttersecurestorage.** { *; }
-keep class com.google.crypto.tink.** { *; }
-dontwarn com.google.crypto.tink.**
-dontwarn javax.annotation.**
-dontwarn java.lang.invoke.**

# Optional Play Core deferred components referenced by Flutter engine
-dontwarn com.google.android.play.core.**
