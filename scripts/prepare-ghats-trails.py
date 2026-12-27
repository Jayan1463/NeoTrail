"""Build the N11E076 pedestrian network from the Drive Southern Zone PBF (osmium 4.4)."""
import json
import sys
from pathlib import Path

import osmium as osm

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
bounds = json.loads((root / "assets/terrain/n11e076.json").read_text())["bounds"]
paths = ("path", "footway", "pedestrian", "steps", "track", "bridleway")
fields = ("name", "surface", "tracktype", "highway", "level", "foot", "access", "oneway")
allowed = (None, "yes", "designated", "permissive", "public")


def restricted(t):
    return (t.get("access") not in allowed or t.get("foot") not in allowed
            or "access:conditional" in t or "foot:conditional" in t
            or t.get("ford", "no") != "no" or "barrier" in t)


# Retain only nodes needed for eligible ways. Split at barriers and tile boundaries.
ways, refs = [], set()
for way in osm.FileProcessor(source, osm.osm.WAY).with_filter(
        osm.filter.TagFilter(*[("highway", kind) for kind in paths])):
    t = way.tags
    if restricted(t) or t.get("area") == "yes" or "construction" in t:
        continue
    props = {k: t[k] for k in fields if k in t}
    if "oneway:foot" in t:
        props["oneway"] = t["oneway:foot"]
    ids = [n.ref for n in way.nodes]
    ways.append((props, ids))
    refs.update(ids)

points = {}
for node in osm.FileProcessor(source, osm.osm.NODE).with_filter(osm.filter.IdFilter(refs)):
    x, y = node.location.lon, node.location.lat
    if (bounds["minLat"] <= y <= bounds["maxLat"] and
            bounds["minLon"] <= x <= bounds["maxLon"] and not restricted(node.tags)):
        points[node.id] = (x, y)

lines = []
for props, ids in ways:
    coords = []
    for node_id in ids + [None]:
        if node_id in points:
            coords.append(points[node_id])
        else:
            if len(coords) >= 2:
                lines.append([props, coords])
            coords = []
if not lines:
    raise ValueError("No eligible trails in N11E076")
print(len(lines), "lines", len(points), "nodes")
(root / "src/data/trails/n11e076.json").write_text(json.dumps(lines, separators=(",", ":")) + "\n")
