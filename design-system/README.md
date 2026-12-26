# Continuum Flow design system

Canonical design foundation for the Continuum website and Android app. Both implementations adapt these semantic tokens to their platform.

## Approved direction
- Modern, connected, calm and precise.
- Balanced Continuum Blue (#4263EB) and Signal Teal (#27BDAE).
- Midnight foundation (#111B2E), light and dark themes.
- Inter typography and balanced information density.
- Standalone continuity symbol; expressive but accessible motion.
- Shared navigation concepts: Home, Memory, Review, Connect.

## Product constraints
- Preserve existing backend, authentication, integrations and data contracts.
- Preserve explicit user consent and approval. No hidden capture or automatic approval.
- Motion must reflect confirmed operation state, not optimistic assumptions.
- Respect reduced-motion settings and accessible contrast.

## Platform expressions
- Web: CSS variables in `web/styles.css`, semantic HTML and responsive layouts.
- Android: Jetpack Compose and Material 3 colour/typography/motion adaptations.
- Keep platform-native interaction patterns while maintaining matching hierarchy and terminology.
