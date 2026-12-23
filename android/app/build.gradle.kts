plugins { id("com.android.application") }

// The app is the web version from the folder above, packed into the APK
val web = tasks.register<Copy>("copyWeb") {
    from(rootDir.parentFile) { include("*.html", "*.css", "*.js", "icon.png") }
    into(layout.buildDirectory.dir("web"))
}
tasks.named("preBuild") { dependsOn(web) }

android {
    namespace = "com.antreaskouloumis.habithell"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.antreaskouloumis.habithell"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "0.1.0"
    }
    sourceSets["main"].assets.directories.add(layout.buildDirectory.dir("web").get().asFile.path)
    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "rules.pro")
            // Signed with this PC's debug key, which is enough to install and update it by hand
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Google's scanner reads the pairing code without a camera permission for this app
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
