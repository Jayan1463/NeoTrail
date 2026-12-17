# Reference screen inventory

Physical iPhone 15 Pro, portrait, 393 × 852 device points; screenshots 1178 × 2556 pixels. Native tool reports pixel ratio 3; use actual image dimensions when converting coordinates.

18 captured states. This is not complete screen coverage. No populated journal, live recording, purchased Pro feature or signed-in community state was created. Reference app data and binary were not modified.

| ID | Navigation path and state | Evidence | Snapshot capture |
| --- | --- | --- | --- |
| R01 | Journal tab → empty state | [PNG](evidence/reference/initial.png) | Screenshot only |
| R02 | Journal → Sort | [PNG](evidence/reference/sort.png) · [AX](evidence/reference/sort.json) | snapshot-74c88a18-7ffd-4a05-8c08-1df0aa235f3b |
| R03 | Journal → Filters (Pro restriction) | [PNG](evidence/reference/filters.png) · [AX](evidence/reference/filters.json) | snapshot-83f1a6e3-83cb-4f98-88c5-f95340505094 |
| R04 | Journal → Add a past hike | [PNG](evidence/reference/add-past-hike.png) · [AX](evidence/reference/add-past-hike.json) | snapshot-d124636d-f70d-48bd-81e2-3b874f00c33b |
| R05 | Map → My hikes | [PNG](evidence/reference/map.png) · [AX](evidence/reference/map.json) | snapshot-45f8cf42-7fb6-4965-b5a4-1325654f5874 |
| R06 | Map → Base map | [PNG](evidence/reference/map-layers.png) · [AX](evidence/reference/map-layers.json) | snapshot-7b01dc75-b053-45d3-a197-f47303d43e0f |
| R07 | Map → Community | [PNG](evidence/reference/community-map.png) · [AX](evidence/reference/community-map.json) | snapshot-61ffe30e-09eb-4010-b822-19acdb6ce18c |
| R08 | Start tab | [PNG](evidence/reference/start.png) · [AX](evidence/reference/start.json) | snapshot-18343678-5f8f-4423-905d-9cd5cfb91a0b |
| R09 | Start → Just walk | PNG (local only) · [AX](evidence/reference/record-ready.json) | snapshot-241083eb-f88e-4259-9f21-e965a3b7d3c8 |
| R10 | Just walk → Collapse stats | PNG (local only) · [AX](evidence/reference/record-collapsed.json) | snapshot-12ea1abd-0287-49b9-b0bd-7bf63492fcf3 |
| R11 | Start → Plan a route | PNG (local only) · [AX](evidence/reference/planner.json) | snapshot-780e3034-c732-4387-b4a4-0f84ad00653c |
| R12 | Plan a route → Search | [PNG](evidence/reference/planner-search.png) · [AX](evidence/reference/planner-search.json) | snapshot-a2121ab9-6be3-4007-858f-03bc7e4a4db3 |
| R13 | Routes tab → empty state | [PNG](evidence/reference/routes.png) · [AX](evidence/reference/routes.json) | snapshot-083cf4f4-8027-4ce7-93bb-14e9bdf4d106 |
| R14 | Profile tab | PNG (local only) · AX (local only) | snapshot-774020cb-74c4-47c6-a7c3-27019fb58a95 |
| R15 | Profile → Settings | PNG (local only) · AX (local only) | snapshot-c8b190be-e88c-4fb3-bc48-dd9a6cfd4019 |
| R16 | Settings → scroll | [PNG](evidence/reference/settings-lower.png) · [AX](evidence/reference/settings-lower.json) | snapshot-c5e9d4ff-5af8-4bf5-adc9-86ede3124a4c |
| R17 | Settings → Off-trail alert | [PNG](evidence/reference/off-trail-settings.png) · [AX](evidence/reference/off-trail-settings.json) | snapshot-fe7d847c-e1ce-40d9-b13d-81982220a5dc |
| R18 | Settings → Offline maps | [PNG](evidence/reference/offline.png) · [AX](evidence/reference/offline.json) | snapshot-9134e6b8-c660-4072-9e7f-74903f17135a |

## Evidence limits

AX snapshots and screenshots are sequential. Some AX snapshots include nodes from the outgoing screen during native push transitions; negative x coordinates are not usable component measurements. The screenshots show the settled appearance. `map-layers.png` includes a transient system notification and should not be used as a clean visual baseline.

The recording preview and collapsed panel were inspected separately. Search shows native keyboard and focus behavior. Empty library and journal are real reference empty states, not seeded examples.

## Uninspected states

Onboarding, populated hike detail, photos/notes steps after GPX import, GPX selection results, route calculation results, active recording/pause/finish, account onboarding, Pro purchase panel, summit collection, other settings subpages, reference dark theme, offline network behavior, and failure states beyond the observed subscription restriction remain unverified.
