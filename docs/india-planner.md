# Offline India planner

Open Plan your path. Type a city, town, peak or viewpoint into the search field, finish typing and tap **Places** under Offline · India. The separate **Search** button uses the existing global online providers. Select a result or tap the map to set the start. **Help**, **Water** and **Rest** list up to six mapped points within 50 km of the last endpoint. Use the filters to narrow the list. Selecting a result adds or replaces the destination and clears the previous calculation. Use the existing path calculator to check whether a route can be made.

The search index works without a connection. Map tiles, online routing and weather can still require internet. **Check weather** sends endpoint coordinates to [Open-Meteo](https://open-meteo.com/en/docs) on demand. The resulting model estimates are for those locations only. Times use the device's time zone. Refresh for a new reading. No alert subscription or automatic rerouting is implied.

## Source and limits

The database in `src/data/indiaPlaces.json` contains data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). This data license applies separately from the application license. The input is [Geofabrik India](https://download.geofabrik.de/asia/india.html), 24 December 2026, 1,725,961,393 bytes. The raw file stays outside Git and the app bundle.

| Group | Records | Included types |
| --- | ---: | --- |
| Places | 9,895 | Named towns, cities, viewpoints and peaks |
| Help | 61,191 | Hospitals, police, fire, ambulance and disaster response |
| Water | 3,361 | Springs and drinking water points |
| Rest | 5,523 | Campsites, huts and shelters |

Rows contain latitude, longitude, OSM type and display label. Node coordinates and the mean vertex positions of closed ways are rounded to five decimals. Relations are excluded. Buildings can have multiple entries. Positions may fall outside a building or away from its entrance. Distance is straight line. The extract lacks dedicated mountain rescue station tags. A mapped facility does not establish staffing, availability, access, water quality or overnight permission. The filter excludes explicit private and prohibited access on the point itself. It does not check surrounding land or route restrictions.

## Rebuild

Use Python 3.12 in a virtual environment with osmium 4.4.0. From the repository root run

```sh
mkdir -p datasets/osm
curl -fL https://download.geofabrik.de/asia/india/india-261224.osm.pbf -o datasets/osm/india-261224.osm.pbf
md5 -q datasets/osm/india-261224.osm.pbf
# Expected baf8fc819fedca9b48d55bb959b7768f
python scripts/india-places.py datasets/osm/india-261224.osm.pbf
npm test
```

If the dated download expires, use a new India extract, verify its published checksum, update the visible attribution date and review the coverage counts and tests before release.
