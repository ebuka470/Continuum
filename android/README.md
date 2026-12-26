# Continuum Android companion (0.3.0)

A native Kotlin Android app for keeping project context continuous across AI tools.

## First-run experience
- Three-step native onboarding introduces Continuum, collects AI-tool preferences, and leads to account creation or sign-in.
- AI-tool choices (ChatGPT, Claude, Gemini, or other assistants) are saved locally as handoff preferences.
- Direct account linking to those AI services is not yet available. The app does not claim that selecting a tool connects an account.
- Email/password account creation and sign-in use the Continuum authentication API. Email confirmation is handled when required by the Supabase project configuration.
- Existing sessions are restored from the encrypted refresh token.

## Main app
- Native Home, Capture, Handoff, and Connections screens.
- Editorial visual system: serif display headings, warm paper surfaces, terracotta actions, sage status accents, rounded cards, and refined touch targets.
- Light and dark themes.
- Four-destination bottom navigation with restrained transitions and press feedback.
- Workspace listing through the authenticated Continuum API.
- Registers the Android companion as a connected device when signing in.
- Android Sharesheet target for text intentionally shared from another app.
- Review screen and separate confirmation before upload.
- Pending candidate review, proposed-decision creation, and dismissal.
- Task-specific context-pack generation and clipboard copy.

## Background sync and privacy
- Encrypted local queue for captures explicitly approved by the user.
- WorkManager background sync with network constraints and retry/backoff.
- Refresh token protected at rest using an Android Keystore AES-GCM key.
- No accessibility service, background screen reading, keyboard monitoring, notification scraping, clipboard watching, or automatic conversation scraping.
- Background work syncs only captures the user has reviewed and explicitly approved. It does not collect new content while the app is closed.
- Shared text is only prefilled for review. It is uploaded only after the user taps Save and confirms.
- Raw capture text is sent to the configured extraction provider (Gemini when configured) to identify decision candidates. Continuum stores a content hash and extracted structured candidates, not the raw captured text. Avoid submitting passwords, authentication codes, or other secrets.
- Provider API connectors remain disabled until an official API, narrow scopes, and a consent flow are implemented.

## Build
Open the `android/` directory in Android Studio with JDK 17 and Android SDK 35 installed. Gradle sync, then build the app module.

The GitHub Actions Android workflow builds a debug APK and uploads it as an artifact on successful builds. This is a sideloadable test build, not a Play Store release. A physical-device pass is required before wider distribution.
