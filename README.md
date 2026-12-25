# Continuum

**Keep the thread. Keep the decisions.**

Continuum is a cross-device project continuity system for work that moves between ChatGPT, Claude, Gemini, a browser and Android. It keeps confirmed decisions, constraints, rejected alternatives, open questions and implementation progress together, rather than treating raw conversation transcripts as the source of truth.

## Live app

- **Web dashboard:** https://continuum-core.onrender.com
- **API health:** https://continuum-core.onrender.com/health
- **Repository:** https://github.com/ebuka470/Continuum

Sign in with the project's Supabase Auth account. The dashboard lets you create/select a workspace, manage project state, review extracted suggestions, resolve potential drift and generate task-specific context packs.

## Product rules

- Decision states are explicit: proposed, confirmed, rejected and superseded.
- AI-extracted candidates remain pending until a person reviews them.
- Accepting a candidate creates a proposed decision; it never confirms it.
- Confirmed decisions are immutable. A change is recorded as a linked successor.
- Rejected alternatives and unresolved questions remain visible in future context packs.
- Captured conversation text is sent only after an explicit user action and consent.
- The API stores a content hash, source metadata and structured extraction output—not the raw captured transcript.

## Architecture

| Layer | Implementation |
| --- | --- |
| API | Node.js 22+, TypeScript, Fastify |
| Identity and database | Supabase Auth, PostgreSQL and row-level security |
| Decision extraction | Gemini API (gemini-2.5-flash by default) |
| Web app | Lightweight browser dashboard served by the API |
| Browser companion | Chrome Manifest V3 extension |
| Mobile companion | Native Kotlin Android app |
| Deployment | Render web service; GitHub Actions CI |

## Browser dashboard

Open https://continuum-core.onrender.com and sign in. The dashboard supports:

- Workspace creation and switching.
- Proposed decision creation, confirmation and rejection.
- Constraint and rejected-alternative records.
- Open-question tracking and resolution.
- Implementation-item status updates.
- Pending extraction-candidate review.
- Drift checks and explicit alert resolution.
- Append-only decision history.
- Task-specific context-pack generation and copying.
- Connected-device registry showing the user's signed-in web, Chrome and Android companions.

## Chrome extension

The extension source is in `extension/`.

1. Open `chrome://extensions` in Chrome.
2. Enable Developer mode.
3. Choose **Load unpacked** and select the repository's `extension/` directory.
4. Sign in, select a workspace, then explicitly capture selected text.
5. Review the text and confirm before upload.

The extension does not scrape full pages or read conversations in the background. See [extension/README.md](extension/README.md).

## Android companion

The native Android project is in `android/`. Open that directory in Android Studio with JDK 17 and Android SDK 35. The app supports sign-in, workspace selection, intentional text sharing for review, candidate review and context-pack generation.

The Android app is a development build, not a Play Store release. A physical-device/emulator verification pass is still required. See [android/README.md](android/README.md).

## Configuration

The API requires these server-side environment variables:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key used by the API |
| `IDEMPOTENCY_SECRET` | At least 32 characters; used to hash idempotency keys |
| `GEMINI_API_KEY` | Optional server-side Gemini key; enables decision extraction |
| `GEMINI_MODEL` | Optional model override; defaults to `gemini-2.5-flash` |
| `CORS_ORIGIN` | Optional comma-separated allowed origins |
| `NODE_ENV` | Set to `production` on deployment |

Never place a Supabase service-role key or Gemini API key in the browser extension, Android app, or web assets. The Gemini key belongs only in the Render service's environment variables.

For local API development:

```bash
npm install
cp .env.example .env
# Fill the required server-side values in .env
npm run dev
```

## Verification

```bash
npm run typecheck
npm test
npm run build
```

GitHub Actions runs the API tests/build and validates the Chrome extension. A separate Android workflow assembles the debug APK.

## Current limitations

- There is no direct OAuth integration with ChatGPT, Claude or Gemini; context packs are reviewed and pasted/shared by the user.
- Access tokens refresh automatically during an active session. The web dashboard keeps tokens in memory, the extension uses browser-session storage, and Android keeps tokens in memory; reloading the web app or restarting Android requires signing in again.
- The Chrome extension has not yet had a full manual Chrome end-to-end verification.
- The Android app has not yet had a full device/emulator end-to-end verification.
- Gemini extraction needs a live authenticated ingest test using a real user-approved capture.
- Team invitations and fine-grained editor/viewer management are not yet exposed in the dashboard.
