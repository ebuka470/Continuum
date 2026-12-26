# Provider OAuth connections

Continuum currently supports account linking for Google, GitHub and Microsoft.

## Callback URL

Register this exact OAuth redirect URI with each provider:

`https://continuum-core.onrender.com/api/connections/oauth/callback`

## Render environment variables

Set these on the Continuum Core service. Keep client secrets server-side; never add them to `web/`, a `NEXT_PUBLIC_*` variable, source control, or a browser bundle.

- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GITHUB_OAUTH_CLIENT_ID`
- `GITHUB_OAUTH_CLIENT_SECRET`
- `MICROSOFT_OAUTH_CLIENT_ID`
- `MICROSOFT_OAUTH_CLIENT_SECRET`
- `APP_BASE_URL=https://continuum-ebuka-chukwukas-projects.vercel.app`
- `API_PUBLIC_URL=https://continuum-core.onrender.com`

The existing `IDEMPOTENCY_SECRET` is used as the root secret for separate AES-256-GCM keys that encrypt the short-lived OAuth state payload and stored provider tokens. It must be a unique, high-entropy production secret and must not be rotated without first migrating/re-encrypting stored tokens. Do not use the development fallback in production.

Ensure `CORS_ORIGIN` includes the exact production web origin. OAuth state is carried as an opaque, authenticated-encrypted state parameter and expires after 10 minutes. It contains the short-lived Continuum session context and PKCE verifier; the provider sees only ciphertext.

## Initial scopes

- Google: `openid email profile`
- GitHub: `read:user user:email`
- Microsoft: `openid profile email User.Read offline_access`

These are identity/profile scopes only. The current release verifies the account and stores encrypted provider credentials. It does **not** import Gmail, Drive files, GitHub repositories, Microsoft files, messages or conversations. Content access must be implemented separately with narrow provider-specific permissions, a source-selection UI and explicit per-import approval.

## Security behavior

- OAuth authorization-code flow with PKCE and a 10-minute AES-256-GCM authenticated-encrypted state parameter.
- Workspace membership is checked before authorization begins.
- Provider tokens are encrypted with AES-256-GCM before database storage.
- RLS scopes records to the authorizing user and workspace; tokens are never returned by the connections API.
- Disconnect removes Continuum's stored credentials. Users should also revoke the app from the provider's own account-security page if they want to withdraw the provider-side grant.
- No background polling or automatic content capture is enabled by account linking.
