import java.net.URL
import java.security.MessageDigest

plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("org.jetbrains.kotlin.plugin.compose")
}

// Pin the upstream Inter font by commit and verify its Git blob SHA before packaging.
// This keeps the licensed font reproducible without checking a generated binary into source.
val interFontOutput = layout.buildDirectory.file("generated/flow-font/res/font/inter_variable.ttf")
val downloadInterFont by tasks.registering {
  outputs.file(interFontOutput)
  doLast {
    val output = interFontOutput.get().asFile
    output.parentFile.mkdirs()
    val fontBytes = URL(
      "https://raw.githubusercontent.com/rsms/inter/353b61b9f4430d5f420d56605a6e7993e0941470/docs/font-files/InterVariable.ttf"
    ).openConnection().apply {
      connectTimeout = 15_000
      readTimeout = 30_000
    }.getInputStream().use { it.readBytes() }

    val digest = MessageDigest.getInstance("SHA-1")
    digest.update("blob ${fontBytes.size}\u0000".toByteArray(Charsets.UTF_8))
    val gitBlobSha = digest.digest(fontBytes).joinToString("") { "%02x".format(it) }
    check(gitBlobSha == "4ab79e0102bbe0ffa1ed879b13e52ac8c6487833") {
      "Inter font checksum mismatch; refusing to package an unverified font."
    }
    output.writeBytes(fontBytes)
  }
}

android {
  namespace = "app.continuum.mobile"
  compileSdk = 35

  sourceSets["main"].res.srcDir(layout.buildDirectory.dir("generated/flow-font/res"))

  buildFeatures {
    compose = true
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  kotlinOptions {
    jvmTarget = "17"
  }

  defaultConfig {
    applicationId = "app.continuum.mobile"
    minSdk = 26
    targetSdk = 35
    versionCode = 4
    versionName = "1.1.0"
  }
}

tasks.named("preBuild").configure {
  dependsOn(downloadInterFont)
}

dependencies {
  implementation("androidx.work:work-runtime-ktx:2.10.0")
  implementation("androidx.datastore:datastore-preferences:1.1.3")
  implementation("androidx.activity:activity-compose:1.10.1")
  implementation(platform("androidx.compose:compose-bom:2025.02.00"))
  implementation("androidx.compose.ui:ui")
  implementation("androidx.compose.ui:ui-tooling-preview")
  implementation("androidx.compose.foundation:foundation")
  implementation("androidx.compose.material3:material3")
  implementation("androidx.compose.material:material")
  implementation("androidx.compose.material:material-icons-extended")
  implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
  debugImplementation("androidx.compose.ui:ui-tooling")
}
