"""Build the offline planner index. Requires osmium 4.4.0 and a Geofabrik India PBF."""
import json
import sys
from pathlib import Path
import osmium as osm

source = Path(sys.argv[1])
groups = {
    "Help": {"amenity": "hospital police fire_station", "emergency": "ambulance_station disaster_response mountain_rescue_station rescue_station"},
    "Water": {"amenity": "drinking_water", "natural": "spring"},
    "Rest": {"tourism": "camp_site alpine_hut wilderness_hut", "amenity": "shelter"},
    "Places": {"place": "city town", "natural": "peak", "tourism": "viewpoint"},
}
tags = {(key, value): group for group, keys in groups.items()
        for key, values in keys.items() for value in values.split()}
rows = {group: [] for group in groups}
ways = []
refs = set()


def classify(obj):
    t = obj.tags
    if t.get("access") in ("private", "no") or t.get("foot") == "no":
        return
    name = t.get("name:en") or t.get("name", "")
    for (key, value), group in tags.items():
        if t.get(key) != value:
            continue
        if group == "Places" and not name:
            continue
        if value == "shelter" and (t.get("shelter_type") in ("public_transport", "smoking")
                                   or "public_transport" in t or t.get("highway") == "bus_stop"):
            continue
        if group == "Water" and t.get("drinking_water") == "no":
            continue
        if group == "Places":
            aliases = [t.get(k) for k in ("name", "alt_name", "old_name", "short_name")]
            if name == "Udhagamandalam":
                aliases.append("Ooty")
            extra = list(dict.fromkeys(a for a in aliases if a and a != name))
            if extra:
                name += " (" + ", ".join(extra) + ")"
        return group, value, name


def add(info, lat, lon):
    group, kind, name = info
    rows[group].append([round(lat, 5), round(lon, 5), kind, name])


objects = osm.FileProcessor(source, osm.osm.NODE | osm.osm.WAY)
for obj in objects.with_filter(osm.filter.TagFilter(*tags)):
    info = classify(obj)
    if not info:
        continue
    if obj.is_node():
        add(info, obj.location.lat, obj.location.lon)
    elif obj.is_closed():
        ids = [n.ref for n in obj.nodes][:-1]
        if ids:
            ways.append((info, ids))
            refs.update(ids)

# Keep only the vertices we need, avoiding an India-sized in-memory node cache.
coords = {n.id: (n.location.lat, n.location.lon)
          for n in osm.FileProcessor(source, osm.osm.NODE).with_filter(osm.filter.IdFilter(refs))}
for info, ids in ways:
    if all(i in coords for i in ids):
        lat, lon = zip(*(coords[i] for i in ids))
        add(info, sum(lat) / len(ids), sum(lon) / len(ids))
for group, entries in rows.items():
    entries.sort()
    print(group, len(entries))
    if not entries:
        raise ValueError(group)
out = Path(__file__).resolve().parents[1] / "src/data/indiaPlaces.json"
out.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n")
