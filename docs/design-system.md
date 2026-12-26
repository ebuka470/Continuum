# Continuum Flow Design System

**Direction:** Continuum Flow — modern, connected, calm and precise.  
**Themes:** Light and dark have equal product status.  
**Density:** Balanced.  
**Typography:** Inter.  
**Brand mark:** Standalone continuity symbol.  
**Motion:** Expressive, purposeful and accessible.

## Product character
Continuum is a shared, user-approved structured context layer across AI assistants—not a chat wrapper or generic task dashboard. The visual language communicates continuity, provenance, state and user control. It must feel like one product across web and native Android while respecting each platform's interaction conventions.

## Principles
1. Lead with the active project thread and its current state.
2. Make relationships and continuity visible without turning every screen into a graph.
3. Distinguish proposed, confirmed, rejected, superseded and unresolved states.
4. Use balanced cards and grouped surfaces; avoid the previous editorial paper-and-serif treatment.
5. Motion communicates state changes and transitions; never imply an operation succeeded before the backend confirms it.
6. Consent remains visible: capture, provider access and source approval are explicit user actions.
7. Keep semantic labels alongside colour and motion; never encode status by colour alone.

## Palette

| Token | Light | Dark |
|---|---|---|
| Midnight | #111B2E | #0B1425 |
| Canvas | #F4F7FB | #111B2E |
| Surface | #FFFFFF | #182235 |
| Raised | #FFFFFF | #202D43 |
| Soft | #EAF0F7 | #26354C |
| Ink | #182235 | #F2F6FC |
| Secondary text | #46546A | #CBD5E3 |
| Muted | #718096 | #9AAAC0 |
| Border | #E1E8F0 | #33445D |
| Strong border | #C9D4E2 | #465A75 |
| Continuum Blue | #4263EB | #9BACFF |
| Signal Teal | #27BDAE | #48D4C4 |
| Success | #16865A | #62D39A |
| Warning | #A66B12 | #F0BD62 |
| Error | #C34242 | #FF8585 |

Blue and teal share emphasis in a balanced way. Teal is the continuity signal and should not replace primary action blue.

## Typography
- Typeface: Inter, sans-serif.
- Display: 36–40px web / 32–36sp Android.
- Page title: 28–30px / 26–30sp.
- Section: 20–22px / 20–22sp.
- Card title: 16–18px / 16–18sp.
- Body: 14–16px / 14–16sp.
- Supporting: 12–13px / 12–13sp.
- Labels: 11–12px / 11–12sp.
- Weights: 400, 500, 600 and 700.

Web uses the official Inter distribution. Android downloads the Inter variable font from a pinned upstream commit during Gradle `preBuild`, verifies the Git blob SHA-1 before packaging, and loads it through the centralized `FlowTypography` family. The font is packaged into the APK, so runtime rendering does not depend on a network connection.

## Spacing, shape and elevation
- 4px base spacing scale: 4, 8, 12, 16, 20, 24, 32, 40px.
- Radius: 10px small, 13px medium, 18px large, 24px extra-large, pill for status.
- Prefer thin semantic borders and restrained shadows. Android uses Material 3 tonal surfaces and matching shape tokens.

## Continuity motif
Use the continuity symbol and connected-line language in the brand, onboarding, context map, progress states and sync feedback. Keep the motif minimal: connected paths should explain real relationships or progress, not decorate every surface.

## Navigation and information architecture
Shared product navigation: **Home, Memory, Review, Connect**.
- Home: current workspace state, activity and items needing attention.
- Memory: decisions, constraints, rejected alternatives, open questions, project state and history.
- Review: extracted suggestions, conflicts and user approval actions.
- Connect: provider accounts, approved sources, devices and sync status.

Web may retain deep links to secondary areas such as Devices and History, but these belong under the shared navigation concepts rather than competing as primary destinations. Android uses native four-item bottom navigation.

## Motion
- Quick feedback: about 160ms.
- Standard interaction: about 240ms.
- Expressive stage transitions: about 420–520ms.
- Use fade and restrained directional movement to express continuity.
- No perpetual decorative animation.
- Honour `prefers-reduced-motion` on web and Android animator settings.

## Accessibility and privacy
- Maintain readable contrast and visible focus states.
- Respect text scaling, keyboard navigation and touch targets.
- Status includes text, not colour alone.
- No automatic cross-app capture, keyboard monitoring, screen reading, notification scraping or clipboard watching.
- Shared content is reviewed and approved by the user before processing.
- AI-tool preferences do not imply live linked accounts.

## Implementation source of truth
- Canonical design tokens: `design-system/tokens/*.json`.
- Web semantic tokens and components: `web/styles.css` and `web/index.html`.
- Android semantic tokens: `android/app/src/main/java/app/continuum/mobile/ContinuumFlowTokens.kt`.
- Android native implementation: Jetpack Compose and Material 3 in `ComposeMainActivity.kt`.
- Keep platform-specific implementations aligned to the same semantic names, values and hierarchy.
