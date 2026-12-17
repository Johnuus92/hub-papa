plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Firma: con i Secrets di GitHub (HUB_KEYSTORE_B64, HUB_KEYSTORE_PASSWORD) usa la chiave privata di Pierluigi;
// altrimenti la chiave «pubblica» del repository, sempre la stessa, così gli aggiornamenti si installano sopra.
val keystoreFile: String? = System.getenv("HUB_KEYSTORE_FILE")
val hubUrl = (project.findProperty("hubUrl") as String?) ?: System.getenv("HUB_WEB_URL") ?: "https://hub-papa.vercel.app"
val runNumber = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "it.hubpapa.salute"
    compileSdk = 35

    defaultConfig {
        applicationId = "it.hubpapa.salute"
        minSdk = 26
        targetSdk = 35
        versionCode = runNumber
        versionName = "1.0.$runNumber"
        buildConfigField("String", "HUB_URL", "\"$hubUrl\"")
    }

    signingConfigs {
        create("hub") {
            if (keystoreFile != null) {
                storeFile = file(keystoreFile)
                storePassword = System.getenv("HUB_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("HUB_KEY_ALIAS") ?: "hub"
                keyPassword = System.getenv("HUB_KEY_PASSWORD") ?: System.getenv("HUB_KEYSTORE_PASSWORD")
            } else {
                storeFile = file("hub-salute-pubblica.jks")
                storePassword = "hubsalute"
                keyAlias = "hub"
                keyPassword = "hubsalute"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("hub")
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
