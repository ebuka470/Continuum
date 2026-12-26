# Continuum Android companion (1.1.0)

A native Kotlin + Jetpack Compose companion for maintaining structured project memory across AI assistants. Continuum is not a chat wrapper: it preserves decisions, constraints, rejected alternatives, open questions, and implementation context.

## Native experience
- Material 3 Jetpack Compose UI aligned to the Continuum Flow design system, with dedicated midnight-based light and dark themes, bundled Inter variable font (SIL Open Font License 1.1), connected brand symbol, balanced surfaces and expressive reduced-motion-aware transitions.
- Three-step first-run onboarding, local AI destination preferences, account creation/sign-in, and first-workspace creation.
- Four-destination bottom navigation: Home, Memory, Review, and Connect.
- Workspace switcher, live 2×2 project-state summary, and editable task-specific context-pack preview.
- Memory tabs for decisions, constraints, rejected alternatives, and open questions.
- Human review queue for extracted suggestions. Accepting a candidate creates a proposed decision; it never confirms it automatically.
- Drift review actions to keep an existing confirmed decision, defer the alert, or dismiss the alert. Resolving an alert does not rewrite project memory.
- Connections screen loads registered devices and recent audit history from authenticated Continuum endpoints.
- Native Android Sharesheet target for text intentionally shared from another app. Shared text is only prefilled for review.
- Edge-to-edge layout, IME-aware forms, animated destination transitions, Material bottom sheets, semantic status pills, and confirmation haptics.

## Connected accounts and approved sources
- Google OAuth account linking with read-only Drive access, launched in the system browser.
- GitHub OAuth account linking and optional GitHub App installation for explicitly selected private repositories.
- Browse connected Drive files and GitHub repositories, approve individual sources, sync a source immediately, and pause or resume scheduled sync.
- The server checks approved and enabled sources on its 15-minute schedule. New extracted suggestions remain pending for human review.
- Provider account credentials remain server-side and encrypted; the Android app stores only its own Continuum refresh token in the Android Keystore-backed vault.

## Backend integration
The Compose activity uses the existing authenticated Continuum API for:
- Sign-up, sign-in, refresh-token restoration, and sign-out.
- Workspace listing, creation, and live workspace state.
- Decision candidate listing, acceptance, and dismissal.
- Context-pack generation and workspace history.
- Connected-device registration and listing.
- Drift-alert resolution.

AI assistant choices (ChatGPT, Claude, Gemini, or other assistants) are stored locally as handoff preferences. Direct account linking to those services is not available and is not implied by selecting a preference.

## Privacy and capture boundaries
- No accessibility service, keyboard monitoring, screen reading, notification scraping, clipboard watching, or automatic conversation scraping.
- Shared text is uploaded only after the user reviews it and confirms the capture.
- Approved captures are encrypted in the local queue and synced by WorkManager when network access is available.
- Refresh tokens are protected at rest with Android Keystore-backed AES-GCM.
- Raw capture text is sent to the configured extraction provider (Gemini when configured) to identify decision candidates. Continuum stores a content hash and structured results, not the raw capture text. Avoid submitting passwords, authentication codes, or other secrets.
- Background sync processes only captures the user explicitly approved; it does not discover new content while the app is closed.

## Build and QA
Open the `android/` directory in Android Studio with JDK 17 and Android SDK 35 installed. Gradle downloads the pinned Inter variable font during `preBuild`, verifies its upstream Git blob SHA-1, and packages it as an Android font resource; the first build therefore requires network access. Gradle sync, then build the app module.

GitHub Actions assembles a debug APK and uploads it as an artifact when Android CI succeeds. This is a sideloadable test build, not a Play Store release. Complete physical-device, accessibility, share-intent, session-restoration, and background-sync QA before wider distribution.
