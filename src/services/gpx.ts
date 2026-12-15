import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { importGpx } from "../model/hike";

export async function pickGpx() {
  const result = await DocumentPicker.getDocumentAsync({
    type: "*/*",
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset.name.toLowerCase().endsWith(".gpx"))
    throw new Error("Choose a file ending in .gpx.");
  if (asset.size && asset.size > 20_000_000)
    throw new Error("Choose a GPX file smaller than 20 MB.");
  return importGpx(
    await new File(asset.uri).text(),
    asset.name.replace(/\.gpx$/i, ""),
  );
}
