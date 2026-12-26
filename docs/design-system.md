# Continuum Hybrid Intelligence Design System

**Direction:** Editorial shell, spatial intelligence within.  
**Themes:** Light and dark have equal product status.  
**Density:** Balanced.

## Product character
Continuum is a living workspace for project thinking, not a generic task dashboard or chat client. Its outer layer is editorial: confident typography, deliberate whitespace, warm paper surfaces and clear narrative hierarchy. Its inner layer is an intelligence environment: connected context, provenance, decision state and history.

## Principles
1. Lead with the current project thread, not a grid of vanity metrics.
2. Use editorial typography to orient; use spatial visualisations to explain relationships.
3. Treat confirmed, proposed, rejected and unresolved states as distinct.
4. Prefer open layouts, rules and grouped lists over stacks of rounded cards.
5. Motion communicates transitions and relationships; it is never decoration without meaning.
6. Keep consent visible: capture and provider connection remain explicit user actions.

## Palette
| Token | Light | Dark |
|---|---|---|
| Canvas | #F2EFE8 | #171C19 |
| Surface | #FAF8F3 | #202722 |
| Raised | #FFFDF8 | #252E28 |
| Soft | #E9E4DA | #2B352E |
| Ink | #252821 | #F0EEE5 |
| Secondary | #55594F | #C9CEC3 |
| Muted | #85877D | #9DA69A |
| Border | #DED9CE | #39443B |
| Accent clay | #A45F48 | #D09275 |
| Sage | #708574 | #A5B9A3 |

## Typography
- Editorial display: Iowan Old Style, Palatino Linotype, Book Antiqua, Georgia.
- Interface: Inter with system sans-serif fallbacks.
- Metadata: compact uppercase sans with increased tracking.
- Context identifiers and state versions: monospaced numerals where available.

## Spatial language
The project context map uses a dark, quiet field against the editorial canvas. Nodes represent confirmed decisions, constraints, open questions, rejected options and implementation items. Edges represent explicit relationships only; the UI must not imply inferred relationships are facts. Node colour is supplementary to labels and status text. Selecting a node opens its provenance, lifecycle and related records.

## Layout and components
- Desktop: narrow graphite navigation rail, generous reading column, asymmetric project overview.
- Mobile: compact native navigation and single-column content.
- Overview: one project hero, attention queue, recent activity and compact state indicators.
- Records: open list rows with thin separators; reserve raised surfaces for focused editing and review.
- Actions: one primary action per region, quiet secondary actions.
- Forms: persistent labels, clear focus, no placeholder-only labelling.

## Motion
- 160–240ms screen transitions with subtle fade and directional movement.
- Context graph reveals connected nodes in sequence; no perpetual animation.
- Press feedback is restrained scale/opacity.
- Honour reduced-motion settings.

## Accessibility and privacy
- Status always includes text, not colour alone.
- Respect touch targets, keyboard focus and readable contrast.
- No automatic cross-app capture. Android Share and explicit browser selection remain user-initiated.
- AI-tool preferences do not represent linked accounts.
- Do not log source text or secrets.

## Implementation
Web tokens and responsive components: `web/styles.css`. Android native surfaces, palette and context motif: `android/app/src/main/java/app/continuum/mobile/MainActivity.kt`.
