# Design system

## Measured light palette

Exact screenshot pixel colors were counted with Pillow and retained in `evidence/reference/measurements.json` and `palette-measurements.json`.

| Token | Color | Evidence |
| --- | --- | --- |
| Canvas | #FFF5E2 | initial/profile/start PNGs |
| Primary ink | #231B07 | initial/profile/start PNGs |
| Card surface | #F6E9CF | profile PNG |
| Raised surface | #EADAB9 | profile/start PNGs |
| Secondary ink | #695A3B | settings/off-trail PNGs |
| Border | #E0CCA7 | off-trail PNG |
| Gold | #D29A55 | filter PNG |
| Olive artwork | #56632E | start PNG |

Sampling identifies rendered pixel values, not the reference app's internal color tokens or source color space. Materials and antialiasing introduce additional shades.

## NeoTrail system

Shared metrics: horizontal inset16, gap12, cards28, sheets32, buttons at least46–53 high, floating navigation62 high, large titles36, headings28, body17, captions13. These are reconstruction choices informed by the captures.

Reference dark appearance is uninspected. NeoTrail's dark palette is independently designed and selectable in Settings; it is not a measured replica. Dynamic Type is enabled through standard Text components, but very large accessibility sizes, contrast and clipping require device validation.

Original topographic artwork is generated with SVG paths. No Hikez illustrations, logos or bundled assets were extracted.
