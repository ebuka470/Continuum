# Continuum Android companion (0.2.0)

The first Android companion milestone is a native Kotlin app using platform views and the Continuum API.

## Included
- Email/password sign-in through Supabase Auth.
- Workspace listing through the authenticated Continuum API.
- Registers the Android companion as a connected device when signing in.\n- Connections overview describing Android Share, explicit browser-extension capture, manual import, and future official API connectors.
- Android Sharesheet target for text shared intentionally from another app.
- A review screen and a separate confirmation before upload.
- Pending candidate review, proposed-decision creation, and dismissal.
- Task-specific context-pack generation and clipboard copy.
- Encrypted local queue for captures explicitly approved by the user.
- WorkManager background sync with network constraints and retry/backoff.
- Refresh token protected at rest using an Android Keystore AES-GCM key.
- Native Android styling with warm editorial surfaces, touch-sized controls, and bottom navigation for Home, Capture, Handoff, and Connections.
- Encrypted session restoration across app restarts.

## Connections\n- The Connections screen is an informational overview, not a claim that external providers are already linked.\n- Android Share is a user-initiated entry point; shared text is only prefilled for review.\n- Provider API connectors remain disabled until an official API, narrow scopes, and consent flow are implemented.\n\n## Privacy
- No accessibility service, background screen reading, keyboard monitoring, notification scraping, or automatic conversation scraping.
- Background work syncs only captures the user has reviewed and explicitly approved. It does not collect new content while the app is closed.
- Android cannot reliably identify every sensitive field in other apps; Continuum therefore never attempts system-wide text capture.
- Shared text is only prefilled for review. It is uploaded only after the user taps Save and confirms.
- The refresh token is encrypted at rest with an AES-GCM key held by Android Keystore so approved queued captures can sync after the app closes. Access tokens are short-lived and refreshed by the worker. Signing out cancels pending work and clears the encrypted local queue and session.
- The extension/API use only the Supabase publishable key. Never use a service-role key in a client app.
- Raw capture text is sent to the configured extraction provider (Gemini when configured) to identify decision candidates. Continuum stores a content hash and extracted structured candidates, not the raw captured text. Avoid submitting passwords, authentication codes, or other secrets; no system-wide sensitive-field detector is assumed.

## Build
Open the `android/` directory in Android Studio with JDK 17 and Android SDK 35 installed. Gradle sync, then build the app module.

The GitHub Actions Android workflow builds a debug APK and uploads it as an artifact on each successful main-branch build. Download it from the repository's Actions → Android CI → Artifacts. This is a sideloadable test build, not a Play Store release. A physical-device pass is still required before wider distribution.
