"""Compile the supplied Drive exports into mobile lookup tables. Requires Pillow and NumPy."""
import csv
import json
from pathlib import Path

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = root / "datasets/drive"
out = root / "src/data"


def save(name, data):
    (out / name).write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")


def places():
    base = json.loads((out / "indiaPlaces.json").read_text())
    additions = {"Water": [], "Rest": [], "Places": []}
    with (source / "Coimbatore_Location_Search.csv").open() as f:
        for row in csv.DictReader(f):
            if row["addresstype"] == "state_district":
                additions["Places"].append([float(row["lat"]), float(row["lon"]),
                                            "district", row["name"] + " District"])
    for key, filename in [("Water", "Drinking_Water_Sources"), ("Rest", "Campsites_and_Shelters")]:
        known = {(lat, lon) for lat, lon, *_ in base[key]}
        for item in json.loads((source / f"Coimbatore_{filename}.geojson").read_text())["features"]:
            tags = item["properties"]
            if any(tags.get(k) in ("no", "private", "restricted", "permit") for k in ("foot", "access")):
                continue
            if key == "Water":
                if tags.get("drinking_water") == "no" or not (
                    tags.get("amenity") == "drinking_water" or
                    (tags.get("amenity") == "water_point" and tags.get("drinking_water") == "yes")
                ):
                    continue
                kind = "drinking_water"
            else:
                if tags.get("amenity") != "shelter" or tags.get("shelter_type") != "sun_shelter":
                    continue
                kind = "shelter"
            if item["geometry"]["type"] != "Point":
                continue
            lon, lat = (round(c, 5) for c in item["geometry"]["coordinates"])
            if (lat, lon) not in known:
                additions[key].append([lat, lon, kind, tags.get("name", "")])
                known.add((lat, lon))
    for rows in additions.values():
        rows.sort()
    return additions


def soils():
    data = json.loads((source / "INDIA_SOIL_MAP_FAO.geojson").read_text())
    assert data["crs"]["properties"]["name"].endswith("CRS84")
    polygons = []
    for feature in data["features"]:
        assert feature["geometry"]["type"] == "Polygon"
        rings = [[round(c, 5) for pair in ring for c in pair]
                 for ring in feature["geometry"]["coordinates"]]
        x, y = rings[0][::2], rings[0][1::2]
        polygons.append([min(x), min(y), max(x), max(y), feature["properties"]["DOMSOI"], rings])
    return polygons


def vegetation():
    with Image.open(source / "Coimbatore_NDVI_1.tif") as image:
        tags = image.tag_v2
        assert image.mode == "F" and image.size == (1024, 1024)
        assert 4326 in tags[34735] and tags[33922][:3] == (0, 0, 0)
        west, north = tags[33922][3:5]
        dx, dy = tags[33550][:2]
        values = np.asarray(image)
        tiles = values.reshape(64, 16, 64, 16)
        valid = (tiles >= -1) & (tiles <= 1)
        counts = valid.sum(axis=(1, 3))
        means = np.where(valid, tiles, 0).sum(axis=(1, 3)) / counts.clip(min=1)
        return dict(west=west, north=north, width=16*dx, height=16*dy,
                    cells=[[round(v, 2) if n >= 128 else None for v, n in zip(row, ns)]
                           for row, ns in zip(means, counts)])


save("indiaSupplement.json", places())
save("indiaSoils.json", soils())
save("coimbatoreNdvi.json", vegetation())
