# Component specification

Measurements below come from native AX snapshots, in device points. Supporting JSON and PNG are in `evidence/reference/`. Snapshot bounds describe accessibility elements, not necessarily their full visible containers.

| Component | Measured bounds/state | Evidence |
| --- | --- | --- |
| Journal large title | x16 y115, 176 × 43 | initial.png; first observed AX |
| Primary empty-journal action | x16 y525, 361 × 53 | initial.png; first observed AX |
| Secondary action | x16 y589, 361 × 53 | initial.png; first observed AX |
| Tab interactive regions | y773, height54; overlapping AX widths85–86 | routes.json |
| Sort options | x127, width251, each42 high | sort.json |
| Filter sheet grabber | x148 y399, 97 × 24; half-screen state | filters.json |
| GPX import area | x16 y239, 361 × 183 | add-past-hike.json |
| Trail name input | x30 y482, 333 × 23 text bounds | add-past-hike.json |
| Start cards | x16/x202; y173/y403; 175–176 × 219 | start.json |
| Recording start button | x158 y694, 77 × 76 | record-ready.json |
| Collapsed statistics button | x16 y604, 361 × 52 | record-collapsed.json |
| Planner top controls | close48; search241 × 48; layer48 | planner.json |
| Search field text bounds | x56 y148, 307 × 22 | planner-search.json |

Visual inference: native system typeface, bold large titles around36, headings around28, body17, rounded cards around28, pill actions and translucent native controls. These font/radius estimates are not exposed original values.

NeoTrail components: Page, T, Icon, Press, RoundButton, Button, Contours, Sheet, LibraryScreen and platform-specific TrailMap. Colors and metrics are centralized in `src/theme/design.ts`. Press feedback respects Reduced Motion; actual device behavior remains unverified.
