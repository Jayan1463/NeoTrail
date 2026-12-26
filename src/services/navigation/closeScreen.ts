import { router } from "expo-router";

/** A deep link can be the first entry in the root stack. */
export function closeScreen(
  fallback: "/map" | "/journal" | "/routes" | "/profile",
) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
