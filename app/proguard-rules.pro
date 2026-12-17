# === Disable R8 optimization (breaks Moshi generic type resolution) ===
-dontoptimize

# === Moshi JSON serialization ===
-keepattributes Signature
-keepattributes RuntimeVisibleAnnotations
-keepattributes RuntimeVisibleParameterAnnotations

# Keep ALL model data classes and their members
-keep class com.skypulse.weather.model.** { *; }

# Keep ALL Moshi classes (required for codegen adapter discovery via @JsonClass annotation)
-dontwarn com.squareup.moshi.**

# === Kotlin ===
-keep class kotlin.Metadata { *; }
-dontwarn kotlin.**

# === Retrofit ===
-keepattributes Exceptions
-keepclasseswithmembers class * {
    @retrofit2.http.* <methods>;
}
# Keep API interface with ALL members and signatures (R8 strips Signature from interfaces)
-keep,allowobfuscation class com.skypulse.weather.data.remote.** { *; }
-keepclassmembers,allowobfuscation class com.skypulse.weather.data.remote.** { *; }
-dontwarn retrofit2.**

# === OkHttp ===
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**

# === Accompanist ===

# === Google Play Services ===
-dontwarn com.google.android.gms.**

# === Kotlin Coroutines ===
-dontwarn kotlinx.coroutines.**

# === AndroidX ===
-dontwarn androidx.lifecycle.**
-dontwarn androidx.activity.**

# === Amap (高德) SDK ===
-keep class com.amap.api.** { *; }
-keep class com.amap.api.services.** { *; }
-dontwarn com.amap.api.**


# === Keep Log calls for debugging ===

# === Hilt / Dagger ===
-dontwarn dagger.hilt.**
-dontwarn javax.inject.**
