import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.cjs";

test("closing a screen pops history or replaces a root deep link exactly once", () => {
  const calls = [];
  let history = false;
  const { closeScreen } = loadCore("src/services/navigation/closeScreen.ts", {
    "expo-router": {
      router: {
        canGoBack: () => history,
        back: () => calls.push("back"),
        replace: (path) => calls.push(path),
      },
    },
  });
  for (const path of ["/map", "/journal", "/routes", "/profile"])
    closeScreen(path);
  history = true;
  closeScreen("/map");
  assert.deepEqual(calls, ["/map", "/journal", "/routes", "/profile", "back"]);
});
