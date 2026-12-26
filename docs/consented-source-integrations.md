# Consent-Based Source Integrations

## Purpose

Continuum should reduce repetitive copy-and-paste without turning a personal continuity tool into a background surveillance system. Integrations are opt-in, source-specific, narrow in scope, visible to the user, and revocable.

This document defines the integration contract before provider-specific connectors are implemented.

## Supported capture modes

1. **Android share target** — the user chooses Share in another app and selects Continuum. Shared text is shown in the Capture review screen; nothing is sent until the user confirms.
2. **Continuum browser extension** — the user explicitly selects text or invokes a capture action on a supported page. No DOM-wide conversation scraping, hidden polling, or automatic page capture.
3. **Official provider integrations** — only where a provider offers a documented API and an authorization flow that permits the requested data access. The user chooses the account and scope, sees exactly what will be imported, and can disconnect at any time.
4. **Manual paste/import** — remains available as a universal fallback.

A provider connector must never claim access to a provider's private conversation history unless the provider's official API explicitly grants that access.

## Hard privacy boundaries

- Do not implement an Android AccessibilityService, keyboard/input-method listener, notification listener, screen recorder, overlay, clipboard watcher, or cross-app screen/text scraper for capture.
- Do not infer that Android can reliably identify every password field, payment field, private message, or other sensitive entry in third-party apps. It cannot.
- Do not collect while Continuum is closed simply because another app is being used.
- Do not upload a shared item until the user has reviewed and explicitly confirmed it.
- Never silently promote extracted candidates into confirmed decisions. Candidate review and state transitions remain user-controlled.
- Do not store provider access tokens in plaintext. Use the platform's secure credential storage and keep access tokens short-lived where supported.
- Do not log captured text, OAuth codes, access tokens, refresh tokens, or provider response bodies.
- Explain when submitted text is sent to an external extraction provider (currently Gemini when configured). Continuum stores structured results and a content hash rather than retaining the raw capture text.

## Connector lifecycle

Each connector follows the same visible lifecycle:

1. **Discover** — show provider name, purpose, data categories requested, and whether the connection is read-only.
2. **Authorize** — use the provider's official OAuth/authorization flow. Request the narrowest available scopes. Never ask the user to paste a provider password or API secret into Continuum.
3. **Configure** — let the user select permitted workspaces, projects, channels, or other provider-defined sources where supported. Show exclusions clearly.
4. **Preview** — show a sample/count and the last-sync status before enabling ongoing sync.
5. **Enable** — require a separate, affirmative user action. Default to off.
6. **Sync** — fetch only the authorized source data, apply incremental cursors, deduplicate idempotently, and queue only approved records for processing.
7. **Pause / disconnect** — immediately stop scheduled fetches. Disconnect revokes the provider grant when the provider supports revocation, deletes local credentials, and gives the user a clear choice about already-imported Continuum records.
8. **Audit** — record connector identity, scope changes, sync timestamps, imported record IDs, and user actions; never record source text or secrets in audit events.

## Data and sync contract

A provider adapter should implement a narrow interface equivalent to:

- `connect()`: complete official authorization and return a securely stored credential reference.
- `getGrantedScopes()`: report the actual scopes granted by the provider, not the scopes requested.
- `listAvailableSources()`: return only sources the grant permits.
- `preview(sourceSelection)`: provide counts and metadata without importing content.
- `sync(sourceSelection, cursor)`: fetch a bounded page of authorized items and return a next cursor.
- `disconnect()`: stop work, revoke where supported, and erase local credentials.

Every imported item must carry provenance: provider, provider item ID, source URL when available, source update time, connector ID, import time, and the granted-scope snapshot. Use idempotency keys derived from provider + source + provider item ID. Treat provider deletions and edits according to documented provider semantics; do not guess.

The sync engine must use bounded pages, exponential backoff, retry limits, cancellation, and per-connector rate-limit handling. Background work may process only a connector the user enabled and source selections the user approved. Pause must prevent new fetches; already-running work must observe cancellation before persisting results.

## Sensitive information handling

Continuum must make the limitation explicit: no general-purpose detector can guarantee that arbitrary third-party text is free of sensitive information.

Before enabling a connector, explain its data categories and provide source exclusions. Before a manual/share capture is submitted, show the content for review and provide an easy cancel/edit path. Add conservative pattern-based warnings only as a supplementary aid; never describe them as complete protection or use them to justify hidden capture.

Credentials, authentication codes, payment details, government identifiers, and private keys should not be submitted. If a user marks a source or item as excluded, that exclusion must be applied before any external extraction call.

## Product UI requirements

- A dedicated **Connections** screen lists each connector, connection state, granted scopes, selected sources, last successful sync, and pause/disconnect actions.
- Each connector is off by default and has a plain-language data-use explanation before authorization.
- Show a clear per-source sync indicator; avoid vague claims such as "sync everything".
- Provide a recent-import history with source provenance and a delete action.
- Display an unmistakable paused/disconnected state.
- On Android, the app may schedule sync using WorkManager only after explicit enablement. Android force-stop and battery policies can delay work; the UI must not promise instant or uninterrupted background execution.

## Rollout sequence

### Stage A — connector foundation
- Define connector metadata, scope display, credential references, sync cursors, consent state, and audit events.
- Add Connections UI with no provider enabled by default.
- Add pause/disconnect and source-exclusion semantics.
- Add tests for consent gating, cancellation, idempotency, and secret-free logs.

### Stage B — one provider pilot
- Select a provider only after confirming its official API supports the intended use and its terms permit it.
- Implement one read-only, narrow-scope connector.
- Require preview and explicit enablement.
- Run security and privacy review before enabling production access.

### Stage C — expand carefully
- Add providers one at a time using the same contract.
- Keep Android share and browser extension capture as dependable fallbacks.
- Do not add integrations that require broad device permissions or undocumented/private APIs.

## Acceptance criteria

- A new connector cannot fetch content before explicit authorization and a separate enable action.
- A connector cannot access sources outside the granted scopes and selected source list.
- Pausing or disconnecting prevents subsequent scheduled fetches.
- Repeated sync pages do not create duplicate imports.
- Revoked/expired credentials fail closed and require reconnection.
- Logs and analytics contain no raw source text or secrets.
- Every imported record can be traced to its source and consent grant.
- No Android accessibility, keyboard, notification, clipboard, or screen monitoring permission is introduced.
- Tests prove that candidate extraction never confirms or supersedes a decision without a user action.
