# Continuum Chrome extension (0.1.0)

This is the first local-development foundation for the Continuum browser companion.

## Current capabilities

- Signs in directly with the Continuum Supabase Auth project.
- Keeps access and refresh tokens in `chrome.storage.session` (they are cleared when the browser session ends).
- Refreshes an expired access token automatically during the active browser session; if the refresh token expires or is revoked, sign in again.
- Lists the signed-in user's accessible workspaces through the authenticated Continuum API.
- Registers the extension as a connected device and updates its last-seen timestamp when the extension opens.
- Opens in Chrome’s side panel (Chrome 116 or later) from the toolbar icon.
- Reads selected page text only after the user presses **Capture selected text** or chooses **Send to Continuum** from the right-click menu.
- Detects ChatGPT, Claude and Gemini from the page address, and records that address (without query or fragment). It is shown before saving and can be removed.
- Keeps drafts and the latest context pack until sign-out or browser close, and remembers the chosen workspace.
- Formats context packs the same way as the web dashboard.
- Shows the captured text for review and requires a second explicit confirmation before upload.
- Sends consented text to `POST /api/ingest`; the API stores a content hash and structured candidates, not the raw text.
- Lists pending decision candidates for the selected workspace.
- Lets the user create a proposed decision from a candidate or dismiss it; it never silently confirms a decision.
- Generates a task-specific context pack and lets the user copy it.

## Local setup

1. In Chrome, open `chrome://extensions`, enable Developer mode, and choose **Load unpacked**.
2. Select this `extension` directory.
3. Sign in with an existing Continuum account. Create a workspace in the app/API first if the account has none. The extension includes only the project's public Supabase publishable key; never replace it with a service-role key.

## Security and scope

- Never put the Supabase service-role key in this extension.
- Tokens are held in session-scoped extension storage, not page localStorage.
- The extension does not scrape full pages, inspect chat DOMs, or run content scripts in the background.
- Selection extraction is initiated by a direct user click and is followed by a visible review step.
- The upload requires a separate confirmation and sends `consent: true`.
- Candidate decisions remain pending until reviewed and accepted in Continuum.
- The extension currently requires the API to allow Chrome extension origins. The API CORS configuration on the feature branch accepts syntactically valid Chrome extension origins; authentication remains mandatory for protected routes.

## Current limitations

- Refresh-token rotation is handled during the active browser session. Ending the browser session clears the stored session.
- No workspace creation UI in the extension yet.
- The extension ID is not pinned; publish/signing configuration and store packaging come later.
