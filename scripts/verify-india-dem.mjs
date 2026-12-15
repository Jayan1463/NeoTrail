import { fromFile } from "geotiff";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.argv[2] ?? "datasets/dem/india");
const manifest = JSON.parse(
  await readFile("datasets/dem/india/manifest.json", "utf8"),
);
const downloads = JSON.parse(
  await readFile(`${root}/download-report.json`, "utf8"),
);
const results = [],
  failed = [];
for (const tile of manifest.tiles) {
  if (!downloads.verified[tile.file]) continue;
  let tiff;
  try {
    tiff = await fromFile(`${root}/${tile.file}`);
    const image = await tiff.getImage();
    const expected = tile.resolutionMeters === 30 ? 3600 : 1200;
    if (image.getWidth() !== expected || image.getHeight() !== expected)
      throw new Error("Unexpected raster dimensions");
    const [lon, lat] = image.getOrigin(),
      [dx, dy] = image.getResolution();
    const tolerance = 1e-6;
    if (
      Math.abs(lon - tile.bounds.west) > tolerance ||
      Math.abs(lat - tile.bounds.north) > tolerance ||
      Math.abs(dx - 1 / expected) > tolerance ||
      Math.abs(dy + 1 / expected) > tolerance
    )
      throw new Error("Unexpected raster georeferencing");
    const samples = await image.readRasters({
      samples: [0],
      interleave: true,
      window: [expected / 2, expected / 2, expected / 2 + 2, expected / 2 + 2],
    });
    if (
      ![...samples].every(
        (value) => Number.isFinite(value) && value >= -32767 && value <= 9000,
      )
    )
      throw new Error("Invalid elevation samples");
    results.push({
      file: tile.file,
      rows: expected,
      cols: expected,
      sampleElevationsMeters: [...samples],
    });
  } catch (error) {
    failed.push({ file: tile.file, error: String(error) });
  } finally {
    await tiff?.close();
  }
}
await writeFile(
  `${root}/raster-validation.json`,
  JSON.stringify(
    {
      checkedAt: new Date().toISOString(),
      checked: results.length,
      expected: manifest.tiles.length,
      failed,
      tiles: results,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify(
    { checked: results.length, expected: manifest.tiles.length, failed },
    null,
    2,
  ),
);
if (failed.length || results.length !== manifest.tiles.length)
  process.exitCode = 1;
