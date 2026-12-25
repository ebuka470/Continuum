# Continuum Chrome extension (0.1.0)

This is the first local-development foundation for the Continuum browser companion.

## Current capabilities

- Signs in directly with the Continuum Supabase Auth project.
- Keeps the access token in `chrome.storage.session` (it is cleared when the browser session ends).
- Lists the signed-in user's accessible workspaces through the authenticated Continuum API.
- Reads selected page text only after the user presses **Capture selected text**.
- Shows the captured text for review and requires a second explicit confirmation before upload.
- Sends consented text to `POST /api/ingest`; the API stores a content hash and structured candidates, not the raw text.
- Generates a task-specific context pack and lets the user copy it.

## Local setup

1. In `popup.js`, replace `REPLACE_WITH_SUPABASE_PUBLISHABLE_KEY` with the project's Supabase publishable key. This is a public client key, not a service-role key.
2. In Chrome, open `chrome://extensions`, enable Developer mode, and choose **Load unpacked**.
3. Select this `extension` directory.
4. Sign in with an existing Continuum account. Create a workspace in the app/API first if the account has none.

## Security and scope

- Never put the Supabase service-role key in this extension.
- Tokens are held in session-scoped extension storage, not page localStorage.
- The extension does not scrape full pages, inspect chat DOMs, or run content scripts in the background.
- Selection extraction is initiated by a direct user click and is followed by a visible review step.
- The upload requires a separate confirmation and sends `consent: true`.
- Candidate decisions remain pending until reviewed and accepted in Continuum.
- The extension currently requires the API to allow Chrome extension origins. The API CORS configuration on the feature branch accepts syntactically valid Chrome extension origins; authentication remains mandatory for protected routes.

## Current limitations

- No refresh-token rotation: when the access token expires, sign in again.
- No workspace creation or candidate-review UI in the extension yet.
- The extension ID is not pinned; publish/signing configuration and store packaging come later.
