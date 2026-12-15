# Safety operations integration

`index.ts` exports the feed and satellite contracts. Import the Trekking Control Centre view directly from `./TrekkingControlCentre` so the feature registry can load without importing React Native UI code. The app's current screen and route registry live outside this ownership folder, so a caller must render `TrekkingControlCentre` and pass its providers and trip status. No live feed or satellite hardware provider is bundled because none was supplied or configured.

## Operations providers

Supply independent `weather`, `trailClosures`, and `rangerWarnings` implementations to `loadOperations` or the component. Each provider receives optional coordinates and a trail ID. It must return a `SourceRecord` with the actual report, named source, observation time, and retrieval time, or `null` if it has no information. `sourceUrl` and `expiresAt` can be supplied when known. Timestamps are ISO 8601 strings.

The component displays source and observation age. Weather older than one hour, and closures or ranger warnings older than 24 hours, are marked stale and hidden from the current-status body. A provider's own expiry time can shorten that window. Missing, malformed, or failed reports are unavailable. Empty closure or warning arrays mean only that the identified source reported none at that observation time; they do not prove the area is safe.

## Satellite providers

Implement `SatelliteProvider` with `availability`, `send`, and optionally `checkDelivery`. `sendSatelliteMessage` checks availability before submission. `pending` means submitted without confirmed delivery. `confirmed` is accepted only with a matching message ID, provider ID, valid timestamp, and nonempty provider reference. Pass the resulting `SatelliteResult` to the control centre to show delivery state. The interface does not imply that any specific satellite device, service, or emergency dispatcher is connected.

Example use from a caller in the existing app:

```tsx
<TrekkingControlCentre
  providers={{
    weather: weatherProvider,
    trailClosures: closureProvider,
    rangerWarnings: rangerProvider,
  }}
  context={{ latitude, longitude, trailId }}
  trek={tripStatus}
  satellite={lastSatelliteResult}
/>
```
