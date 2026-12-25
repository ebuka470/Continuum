# Continuum Android companion (0.1.0)

The first Android companion milestone is a native Kotlin app using platform views and the Continuum API.

## Included
- Email/password sign-in through Supabase Auth.
- Workspace listing through the authenticated Continuum API.
- Registers the Android companion as a connected device when signing in.
- Android Sharesheet target for text shared intentionally from another app.
- A review screen and a separate confirmation before upload.
- Pending candidate review, proposed-decision creation, and dismissal.
- Task-specific context-pack generation and clipboard copy.

## Privacy
- No accessibility service, background screen reading, or automatic conversation scraping.
- Shared text is only prefilled for review. It is uploaded only after the user taps Save and confirms.
- Access and refresh tokens remain in memory and are not written to disk. The app refreshes an expired access token during the active process. Signing out clears both; restarting the process requires signing in again.
- The extension/API use only the Supabase publishable key. Never use a service-role key in a client app.
- The server stores a content hash and extracted structured candidates, not raw captured text.

## Build
Open the `android/` directory in Android Studio with JDK 17 and Android SDK 35 installed. Gradle sync, then build the app module.

This is a development foundation, not a Play Store release. A device/emulator pass is still required for the share target, authentication, and API workflows.
