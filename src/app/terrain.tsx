import { closeScreen } from "../services/navigation/closeScreen";
import { useEffect, useState } from "react";
import { Alert, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Button, Page, RoundButton, T } from "../components/UI";
import { useTrail } from "../state/TrailStore";
import {
  loadTerrainSettings,
  saveTerrainSettings,
  DEFAULT_TERRAIN_SETTINGS,
  TerrainSettings,
} from "../services/storage/terrainSettings";
import {
  loadImportedWorkspace,
  saveImportedWorkspace,
} from "../services/import/importStorage";
import {
  importGeoTiff,
  importTrailText,
  MAX_IMPORT_BYTES,
  validateDem,
  validateTerrainCostSurfacePackage,
} from "../services/import/dataImport";
import { regionalTerrainMetadata } from "../services/dem/regionalTerrain";
import { importWorldCoverGeoTiff } from "../services/import/worldCover";
import type { TerrainRoutingWeights } from "../services/routing/terrainRoutingEngine";

export default function Terrain() {
  const { palette: p } = useTrail();
  const [settings, setSettings] = useState<TerrainSettings>(
      DEFAULT_TERRAIN_SETTINGS,
    ),
    [coverage, setCoverage] = useState("Loading saved coverage…"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function refresh() {
    await Promise.resolve();
    const loaded = await loadImportedWorkspace();
    const d = loaded.dem.getDataset();
    setCoverage(
      `${d.dataset}\n${d.dimensions.rows} × ${d.dimensions.cols} cells · ${d.resolutionMeters.toFixed(0)} m resolution\n${d.bounds.minLat.toFixed(4)}…${d.bounds.maxLat.toFixed(4)}°N / ${d.bounds.minLon.toFixed(4)}…${d.bounds.maxLon.toFixed(4)}°E\n${loaded.dataset?.segments.length ?? 0} imported trail segments · ${loaded.workspace.overlays?.length ?? 0} terrain overlays`,
    );
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      void Promise.all([
        loadTerrainSettings().then(setSettings),
        refresh(),
      ]).catch((e) => setError(String(e)));
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  async function pick(kind: "dem" | "trails" | "cover" | "package") {
    setBusy(true);
    setError("");
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });
      if (picked.canceled) return;
      const asset = picked.assets[0],
        file = new File(asset.uri);
      if ((asset.size ?? file.size) > MAX_IMPORT_BYTES)
        throw new Error("Crop imports below 32 MB first.");
      const { workspace, dem } = await loadImportedWorkspace();
      let next = { ...workspace, origin: "manual" as const };
      if (kind === "dem") {
        const raster = /\.tiff?$/i.test(asset.name)
          ? await importGeoTiff(await file.arrayBuffer(), asset.name)
          : validateDem(JSON.parse(await file.text()));
        next = {
          ...next,
          dem: raster,
          overlays: undefined,
          overlaySource: undefined,
        };
      }
      if (kind === "package") {
        const value = validateTerrainCostSurfacePackage(
          JSON.parse(await file.text()),
        );
        next = {
          ...next,
          dem: value.dem,
          overlays: value.overlays,
          overlaySource: asset.name,
        };
      }
      if (kind === "trails") {
        const trailFormat = /\.gpx$/i.test(asset.name)
          ? ("gpx" as const)
          : ("geojson" as const);
        const trailText = await file.text();
        importTrailText(trailText, trailFormat, dem, asset.name);
        next = { ...next, trailText, trailFormat, trailName: asset.name };
      }
      if (kind === "cover") {
        const overlays = await importWorldCoverGeoTiff(
          await file.arrayBuffer(),
          dem.getDataset(),
        );
        next = {
          ...next,
          dem: dem.getDataset(),
          overlays,
          overlaySource: asset.name,
        };
      }
      await saveImportedWorkspace(next);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      title="Terrain & offline data"
      actions={
        <RoundButton
          name="close"
          label="Close terrain settings"
          onPress={() => closeScreen("/map")}
        />
      }
    >
      <View
        style={{
          backgroundColor: p.surface,
          borderRadius: 24,
          padding: 20,
          gap: 10,
        }}
      >
        <T style={{ fontSize: 20, fontWeight: "700" }}>
          Saved elevation coverage
        </T>
        <T style={{ color: p.muted, lineHeight: 23 }}>{coverage}</T>
      </View>
      <View
        style={{
          backgroundColor: p.surface,
          borderRadius: 24,
          padding: 18,
          marginTop: 14,
          gap: 8,
        }}
      >
        <T style={{ fontWeight: "700" }}>
          Your regional dataset · ready automatically
        </T>
        <T>{regionalTerrainMetadata.dataset}</T>
        <T style={{ color: p.muted, fontSize: 13 }}>
          11–12°N · 76–77°E · approximately 31 m cells ESA WorldCover 2021
          forest and water costs included. Both algorithms run for all terrain
          objectives.
        </T>
      </View>
      <T style={{ marginVertical: 18 }}>
        DEM grids, terrain costs and trails stay on this device for offline
        route calculation. Base map tiles still need network coverage.
      </T>
      <View style={{ gap: 12 }}>
        <Button
          title="Import DEM · GeoTIFF or JSON"
          disabled={busy}
          onPress={() => void pick("dem")}
        />
        <Button
          title="Import trails · GPX or GeoJSON"
          disabled={busy}
          onPress={() => void pick("trails")}
        />
        <Button
          title="Import terrain cost package"
          secondary
          disabled={busy}
          onPress={() => void pick("package")}
        />
        <Button
          title="Import WorldCover GeoTIFF"
          secondary
          disabled={busy}
          onPress={() => void pick("cover")}
        />
      </View>
      <T style={{ fontWeight: "700", fontSize: 22, marginTop: 28 }}>
        Terrain costs
      </T>
      <T style={{ color: p.muted, marginVertical: 10 }}>
        Maximum slope (%) · 5–80
      </T>
      <TextInput
        accessibilityLabel="Maximum slope percent"
        keyboardType="numeric"
        value={String(settings.maximumOffTrailSlopePercent)}
        onChangeText={(value) =>
          setSettings((v) => ({
            ...v,
            maximumOffTrailSlopePercent: Number(value),
          }))
        }
        style={{
          padding: 14,
          backgroundColor: p.raised,
          color: p.text,
          borderRadius: 16,
        }}
      />
      {(Object.keys(settings.weights) as (keyof TerrainRoutingWeights)[]).map(
        (key) => (
          <View key={key} style={{ marginVertical: 10, gap: 6 }}>
            <T>{key.replace(/([A-Z])/g, " $1").replace("Weight", "")} · 0–10</T>
            <TextInput
              accessibilityLabel={key}
              keyboardType="decimal-pad"
              value={String(settings.weights[key])}
              onChangeText={(value) =>
                setSettings((v) => ({
                  ...v,
                  weights: { ...v.weights, [key]: Number(value) },
                }))
              }
              style={{
                padding: 14,
                borderRadius: 16,
                backgroundColor: p.raised,
                color: p.text,
              }}
            />
          </View>
        ),
      )}
      {!!error && (
        <T
          accessibilityLiveRegion="polite"
          style={{ color: p.accent, marginVertical: 14 }}
        >
          {error}
        </T>
      )}
      <Button
        title="Save terrain settings"
        onPress={() => {
          void saveTerrainSettings(settings)
            .then(() =>
              Alert.alert(
                "Saved",
                "New routes will use these terrain settings.",
              ),
            )
            .catch((e) => setError(String(e)));
        }}
      />
    </Page>
  );
}
