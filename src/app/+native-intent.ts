// Added by @ceraph/react-native-mcp.
//
// React Native delivers every deep link to ALL Linking listeners and none can
// consume it, so Ceraph's app-scoped control links reach expo-router too.
// expo-router would resolve a control URL as an application route and
// route "/reload" and show "Unmatched Route". Returning null tells expo-router
// not to redirect — the app stays where it is — while Ceraph's in-app shim
// still receives the same event and performs the reload.
//
// Safe to keep in production: it only ignores Ceraph's reserved scheme family.
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string | null {
  try {
    if (typeof path === "string" && path.startsWith("ceraph+")) {
      return null;
    }
    return path;
  } catch {
    // Never throw from here — Expo warns it can crash the app.
    return path;
  }
}
