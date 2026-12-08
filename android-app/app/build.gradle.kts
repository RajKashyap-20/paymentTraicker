plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val configuredApiUrl = providers.gradleProperty("spendsenseApiBaseUrl")
    .orElse(providers.environmentVariable("SPENDSENSE_API_BASE_URL"))
    .getOrElse("https://api.example.invalid/api")
val apiUrlForRelease = configuredApiUrl
val releaseStoreFile = providers.environmentVariable("ANDROID_KEYSTORE_PATH").orNull
val releaseStorePassword = providers.environmentVariable("ANDROID_KEYSTORE_PASSWORD").orNull
val releaseKeyAlias = providers.environmentVariable("ANDROID_KEY_ALIAS").orNull
val releaseKeyPassword = providers.environmentVariable("ANDROID_KEY_PASSWORD").orNull

android {
    namespace = "com.spendsense.mobile"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.spendsense.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = providers.environmentVariable("APP_VERSION_CODE").orElse("1").get().toInt()
        versionName = providers.environmentVariable("APP_VERSION_NAME").orElse("1.0.0").get()
        testInstrumentationRunner = "android.test.InstrumentationTestRunner"
        buildConfigField("String", "API_BASE_URL", "\"$configuredApiUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    signingConfigs {
        create("release") {
            if (releaseStoreFile != null && releaseStorePassword != null
                && releaseKeyAlias != null && releaseKeyPassword != null) {
                storeFile = file(releaseStoreFile)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        debug {
            isDebuggable = true
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            buildConfigField(
                "String",
                "API_BASE_URL",
                "\"${if (configuredApiUrl == "https://api.example.invalid/api") "http://10.0.2.2:5000/api" else configuredApiUrl}\""
            )
        }
        release {
            isMinifyEnabled = true
            manifestPlaceholders["usesCleartextTraffic"] = "false"
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

tasks.configureEach {
    if (name == "preReleaseBuild") {
        doFirst {
            require(apiUrlForRelease.startsWith("https://") && !apiUrlForRelease.contains("example.invalid")) {
                "Set -PspendsenseApiBaseUrl=https://your-api.example/api (or SPENDSENSE_API_BASE_URL) before building a release."
            }
            require(releaseStoreFile != null && releaseStorePassword != null
                && releaseKeyAlias != null && releaseKeyPassword != null) {
                "Set the Android release keystore environment variables before building a signed release."
            }
        }
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}
