# Map interaction analysis

## Observed reference

The My hikes map shows an empty-state card above a three-value summary, with floating bottom tabs. A top segmented control switches between My hikes and Community. Community shows a join invitation and route status/filter controls. Apple Maps attribution is visible in captured map/recording screens.

Base map options observed: Standard, Satellite, Outdoor, IGN map, IGN aerial photo, OpenStreetMap and Kartverket. Their availability in a menu is verified; every layer's rendering and licensing behavior was not tested.

Planner shows a search pill, layers, crosshair, locate, undo/redo and a lower start/finish panel. Search raises a keyboard. No route calculation was triggered. Recording centers near the user's location and has collapsible stats. No claim is made about the reference's actual provider architecture or routing algorithm.

## NeoTrail implementation

Apple Maps through react-native-maps on iOS, with Standard/Satellite/Hybrid choices, user-initiated foreground location and route polylines. GPX segment gaps remain separate polylines. The journal map aggregates stored hikes. Map padding reserves space for lower panels.

Manual planning saves waypoints connected by straight lines and explicitly explains that this does not calculate a walkable trail. Trail-following routing, offline tile packs, 3D flyover and the other reference providers are not implemented. Foreground GPS recording pauses when the app backgrounds; background navigation is not claimed.
