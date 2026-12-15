import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.cjs";

test("live navigation survives reopen without adding a saved route and clears independently", async () => {
  const library = JSON.stringify({ routes: [{ id: "existing" }], hikes: [] });
  const disk = new Map([["neotrail.library.v1", library]]);
  const service = loadCore("src/services/activePath.ts", {
    "@react-native-async-storage/async-storage": {
      getItem: async (key) => disk.get(key) ?? null,
      setItem: async (key, value) => disk.set(key, value),
      removeItem: async (key) => disk.delete(key),
    },
  });
  assert.equal(await service.readActivePath(), undefined);
  const path = {
    id: "navigation-only",
    points: [{ latitude: 11, longitude: 76 }],
    navigation: { summary: "Follow the forest path" },
  };
  await service.setActivePath(path);
  assert.deepEqual(await service.readActivePath(), path);
  assert.equal(disk.get("neotrail.library.v1"), library);
  await service.clearActivePath();
  assert.equal(await service.readActivePath(), undefined);
  assert.equal(disk.get("neotrail.library.v1"), library);
});
