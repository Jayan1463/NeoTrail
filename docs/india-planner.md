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

## Regional offline layers

The December 2026 shared exports supplement the national index. Coimbatore District and one explicitly tagged drinking water tap are additional results. Four mapped drinking points and the sun shelter already matched the index. The importer skips transit shelters, private wells and wells without a drinking water designation.

The planner shows the dominant soil group from 634 India soil polygons using the [FAO–UNESCO legend](https://www.fao.org/4/as360e/as360e.pdf). The Coimbatore NDVI layer summarizes a supplied satellite snapshot over 76.95–77.05° E and 10.98–11.08° N. Each cell averages a 16 × 16 pixel block with at least half its samples in the valid range of −1 to 1. Both layers provide approximate context only. Neither determines access, slope stability or route cost.

**Check weather** requests current conditions and the probability and amount of precipitation for the hour containing the model timestamp. The downloaded weather CSV is historical. The fire CSV has only a header. Live FIRMS and Copernicus requests require credentials. No landslide severity is inferred from the unlabelled raster classes.

### Offline hiking

Choose the trail network and Hike, then turn downloads off. The N11E076 tile includes 4,766 lines from the 22 December 2026 Southern Zone extract © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The planner uses the paths within the active elevation window if no nearby imported network is present. It can also use them if the online trail request fails. Coverage is limited to the bundled tile and paths can be disconnected. Access tags and barriers are filtered during preparation. Protected area boundaries, temporary closures and actual permission still need independent verification.

The automated test uses Race Course Walking Path from 11.0004769, 76.981935 to 11.0003531, 76.9736049 with the bundled elevation samples. It checks all seven objectives offline and with a simulated failed network request.

### Rebuild the regional data

Place these exports under the ignored directory `datasets/drive/` using their original names.

- `INDIA_SOIL_MAP_FAO.geojson` and `Coimbatore_NDVI_1.tif`
- `Coimbatore_Location_Search.csv`, `Coimbatore_Drinking_Water_Sources.geojson` and `Coimbatore_Campsites_and_Shelters.geojson`
- `southern-zone-261222.osm.pbf`

Run the following after generating the national index, with Pillow, NumPy and osmium 4.4.0 installed.

```sh
python scripts/prepare-india-layers.py
python scripts/prepare-ghats-trails.py datasets/drive/southern-zone-261222.osm.pbf
npm test
```
