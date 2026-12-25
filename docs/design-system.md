# Continuum Editorial Design System

**Direction:** Editorial Workspace  
**Themes:** Light and dark  
**Density:** Balanced

## Design principles
1. Make project state legible: decisions, constraints, questions, suggestions, and history are distinct.
2. Give important thinking room through deliberate spacing and restrained hierarchy.
3. Treat the interface like a working document: editorial serif display typography, efficient sans-serif UI typography.
4. Use colour semantically. Status colours always accompany text labels.
5. Keep the user in control. Suggestions never look like approved decisions.
6. Respect each device: persistent desktop rail, compact sticky mobile navigation, single-column mobile reading flow.

## Foundations

### Colour tokens

| Role | Light | Dark |
|---|---|---|
| Canvas | #F4F1EB | #1E201E |
| Surface | #FFFDF9 | #272925 |
| Raised surface | #FFFFFF | #2D302B |
| Soft surface | #EEE9E0 | #33362F |
| Primary text | #282722 | #EEE9DF |
| Secondary text | #514F48 | #D1CABE |
| Muted text | #817D73 | #A49F92 |
| Border | #E3DDD2 | #41443C |
| Accent | #96533F | #D08A70 |
| Confirmed / complete | Sage | Soft sage |
| Proposed / open | Amber | Soft amber |
| Rejected / blocked | Muted red | Soft red |

### Typography
- Display: Georgia-compatible editorial serif stack (Iowan Old Style, Palatino Linotype, Book Antiqua, Georgia).
- Interface: Inter with system sans-serif fallbacks.
- Display headings use regular/medium weight, compact tracking, and generous line-height.
- Labels and metadata use compact uppercase text with letter spacing.
- Body copy prioritizes comfortable line-height and readable contrast.

### Spacing and shape
- Base spacing unit: 4px; common steps: 8, 12, 16, 20, 24, 32, 40px.
- Controls: 8px radius; records: 13px; panels: 19px; welcome surfaces: 25px.
- Borders are subtle; shadows are soft and reserved for elevation.

## Components

### Navigation
- Desktop: 258px dark rail, brand, workspace selector, section links, privacy note and sign-out.
- Mobile: sticky compact header with horizontally scrollable section links.
- Active navigation uses a restrained accent marker and surface change.

### Buttons
- Primary: filled editorial accent, reserved for the main action in a region.
- Secondary: soft accent surface for supportive actions.
- Quiet: transparent, low-emphasis actions.
- Destructive: muted red treatment and explicit confirmation for irreversible operations.
- Disabled and loading states reduce emphasis and prevent repeated submission.

### Surfaces and records
- Panels group related workflows.
- Record cards use clear title/status alignment, concise supporting details, and grouped actions.
- Status pills always include lifecycle labels; colour is supplementary.
- Empty states explain what belongs in a section and how to begin.

### Forms
- Labels remain visible above controls.
- Inputs use warm raised surfaces, clear focus rings, and readable placeholders.
- Textareas retain comfortable line-height and vertical resizing.
- Inline forms use a soft surface to distinguish editing from saved records.

### Appearance
- First visit follows the operating-system colour preference.
- The appearance control switches between light and dark.
- Explicit selection is stored locally as a display preference only; it contains no project or account data.

## Responsive behaviour
- Above 1120px: full navigation rail and spacious multi-column content.
- 761–1120px: narrower rail and balanced two-column overview.
- At 760px and below: sticky compact navigation, single-column sections, full-width forms, touch-friendly controls.
- At 390px and below: tighter outer gutters while preserving readable type and control sizes.

## Accessibility and motion
- Keyboard-visible focus rings on interactive elements.
- Semantic headings, labels, buttons, and status text are preserved.
- Status is not communicated by colour alone.
- Reduced-motion preferences disable nonessential transitions.
- Controls retain accessible names when visible labels are abbreviated on small screens.

## Implementation
The shared token and component layer lives in web/styles.css. Theme preference and switching live in web/app.js; the control is in web/index.html. PWA install colours are aligned in web/manifest.webmanifest, and the shell cache version is advanced in web/sw.js.
