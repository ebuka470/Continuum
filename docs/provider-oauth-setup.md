# Provider OAuth connections

Continuum currently supports account linking for Google and GitHub.

## Callback URL

Register this exact OAuth redirect URI with each provider:

`https://continuum-core.onrender.com/api/connections/oauth/callback`

## Render environment variables

Set these on the Continuum Core service. Keep client secrets server-side; never add them to `web/`, a `NEXT_PUBLIC_*` variable, source control, or a browser bundle.

- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GITHUB_OAUTH_CLIENT_ID`
- `GITHUB_OAUTH_CLIENT_SECRET`
- `APP_BASE_URL=https://continuum-ebuka-chukwukas-projects.vercel.app`
- `API_PUBLIC_URL=https://continuum-core.onrender.com`

The existing `IDEMPOTENCY_SECRET` is used as the root secret for separate AES-256-GCM keys that encrypt the short-lived OAuth state payload and stored provider tokens. It must be a unique, high-entropy production secret and must not be rotated without first migrating/re-encrypting stored tokens. Do not use the development fallback in production.

Ensure `CORS_ORIGIN` includes the exact production web origin. OAuth state is carried as an opaque, authenticated-encrypted state parameter and expires after 10 minutes. It contains the short-lived Continuum session context and PKCE verifier; the provider sees only ciphertext.

## GitHub App for private repositories

Create a GitHub App in GitHub Developer Settings. Set the Homepage URL to `https://continuum-ebuka-chukwukas-projects.vercel.app` and the Setup URL to `https://continuum-core.onrender.com/api/connections/github-app/callback`. Enable installation on user and organization accounts as needed. Set repository permissions to **Contents: Read-only** and **Metadata: Read-only**; do not grant write, administration, issues, pull-request, or webhook permissions for this sync feature. Configure the app to install on selected repositories, not all repositories. Generate a private key and copy the App ID, App slug, and PEM private key into Render environment variables:

- `GITHUB_APP_ID`
- `GITHUB_APP_SLUG`
- `GITHUB_APP_PRIVATE_KEY` (preserve PEM header/footer; Render accepts multiline values)

Users install the app into an account and choose repositories on GitHub's installation screen. Continuum stores the installation reference only; short-lived installation access tokens are minted when needed and are not persisted. The user must still connect their GitHub account in Continuum for workspace identity and must explicitly select each repository for sync.

## Background sync

The worker endpoint is `POST https://continuum-core.onrender.com/api/internal/sources/sync-due`. It requires a bearer secret and a Supabase service-role key configured server-side. The scheduled runner should invoke it every 15 minutes. It processes at most 20 due sources per run, skips paused sources, records errors per source, and stores content hashes and extracted pending suggestions rather than raw source text.

Required Render environment variables:

- `SUPABASE_SERVICE_ROLE_KEY` (from Supabase Project Settings → API Keys; secret key, server-side only)
- `SOURCE_SYNC_CRON_SECRET` (a high-entropy random bearer secret shared with the scheduler)

## Initial scopes

- Google: `openid email profile https://www.googleapis.com/auth/drive.readonly`
- GitHub: `read:user user:email public_repo`

Google Drive read-only access and GitHub public-repository read access are requested during OAuth. Users must reauthorize existing connections to grant these expanded scopes. Users then select individual Drive files or public repositories in Continuum before sync. Private GitHub repositories are accessed only through the separately installed GitHub App with selected-repository Contents: Read-only permissions. Google Drive read-only is a restricted Google scope and public production use may require Google verification and a security assessment. The initial sync extracts structured suggestions; raw file/repository text is not retained. Scheduled polling is configured separately and requires the service-role and scheduler secrets described above.

## Security behavior

- OAuth authorization-code flow with PKCE and a 10-minute AES-256-GCM authenticated-encrypted state parameter.
- Workspace membership is checked before authorization begins.
- Provider tokens are encrypted with AES-256-GCM before database storage.
- RLS scopes records to the authorizing user and workspace; tokens are never returned by the connections API.
- Disconnect removes Continuum's stored credentials. Users should also revoke the app from the provider's own account-security page if they want to withdraw the provider-side grant.
- No background polling or automatic content capture is enabled by account linking.
