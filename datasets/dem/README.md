# Regional terrain source

The supplied `Copernicus_DSM_COG_10_N11_00_E076_00_DEM.tif` is preserved unchanged.

- WGS84 / EPSG:4326, PixelIsPoint registration.
- 3,600 × 3,600 samples, approximately 30.92 m north/south sample spacing.
- Sample centers span 11.0002778–12°N and 76–76.9997222°E.
- Source file SHA-256: `717edb70dcd7f132ebf44466189a9f461d8137b3c36713ee407b8456f1f14884`.

`node scripts/prepare-terrain.mjs` prepares the mobile files in `assets/terrain/`: signed little-endian int16 elevations at 0.5 m increments (maximum quantization error 0.25 m), a categorical land-cover byte per sample, and provenance metadata. Native routing reads regional windows rather than parsing the full TIFF/JSON on the JS thread. Larger extents use a reported coarser grid to bound device memory.

The matching cover grid uses nearest-neighbour samples of ESA WorldCover 2021 v200, sourced from its public N09E075 Cloud Optimized GeoTIFF. It is a classification map from 2021, not live access/closure or walkability information. Water and unknown classes are excluded from DEM corridors. Forest resistance is adjustable; imported closures remain blocked.

Run `.venv/bin/python scripts/render-land-cover.py` to render the same categorical grid as the map overlay. The overlay is independent of the satellite base map and does not claim a newer observation date.

Sources:

- [Copernicus DEM dataset and surface-model description](https://registry.opendata.aws/copernicus-dem/).
- [ESA WorldCover data access and attribution](https://esa-worldcover.org/en/data-access).
- [WorldCover 2021 v200 dataset citation](https://doi.org/10.5281/zenodo.7254221).

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. WorldCover is provided under CC BY 4.0.

Copernicus is a digital surface model: tree canopy and structures can influence slopes. Neither this raster nor WorldCover guarantees terrain or forest-route safety. Downloaded coverage uses public Copernicus / ESA COG windows and is persisted for offline reuse; unavailable coverage produces an error rather than a fabricated line.

## India and hill-region collection

The separate [India collection](india/README.md) contains the nationwide 90 m and regional 30 m tile inventory, resumable downloader, verification tools, and free online API notes. Bulk files stay outside the mobile bundle.
