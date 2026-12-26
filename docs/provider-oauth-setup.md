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

## Initial scopes

- Google: `openid email profile https://www.googleapis.com/auth/drive.readonly`
- GitHub: `read:user user:email public_repo`

Google Drive read-only access and GitHub public-repository read access are requested during OAuth. Users must reauthorize existing connections to grant these expanded scopes. Users then select individual Drive files or public repositories in Continuum before sync. Private GitHub repositories are excluded in this release; a GitHub App with repository-level read-only permissions is the planned route for private repositories. Google Drive read-only is a restricted Google scope and public production use may require Google verification and a security assessment. The initial sync extracts structured suggestions; raw file/repository text is not retained. This release provides user-triggered sync, not yet unattended scheduled polling.

## Security behavior

- OAuth authorization-code flow with PKCE and a 10-minute AES-256-GCM authenticated-encrypted state parameter.
- Workspace membership is checked before authorization begins.
- Provider tokens are encrypted with AES-256-GCM before database storage.
- RLS scopes records to the authorizing user and workspace; tokens are never returned by the connections API.
- Disconnect removes Continuum's stored credentials. Users should also revoke the app from the provider's own account-security page if they want to withdraw the provider-side grant.
- No background polling or automatic content capture is enabled by account linking.
