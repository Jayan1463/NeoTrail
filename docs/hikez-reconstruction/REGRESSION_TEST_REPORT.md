> Updated installation status: stable Xcode27.2 built and signed NeoTrail, and the app is now installed/running on the physical iPhone. The older blocker descriptions below are historical. See FINAL_QA_REPORT.md for current verification limits.

# Regression test report

## Executed

`npm test`:9 domain tests passed. `npm run typecheck`:passed. `npm run lint`:passed with no warnings at the checkpoint. Exact output is in `evidence/neotrail/checks.txt`.

Covered: recovery freezes elapsed time, corrupt backup rejection, stale timestamp rejection, illegal state changes, date-line distances, paused elapsed time and point acceptance, segment-gap distance, GPX import/export round trip and escaping, malformed/entity/invalid-coordinate rejection, namespace handling and preservation of multiple segments.

## Not executed

Native navigation, sheet dragging, permission prompts, live recording, background pause, persistence failure UI, GPX file picker, file sharing, map layers/gestures, dark theme, VoiceOver, Dynamic Type and Reduced Motion have not been tested on NeoTrail. No simulator test was substituted for the physical-phone request.

Hikez reference navigation was physically inspected over USB; it is not evidence that NeoTrail's equivalent workflow passes.
