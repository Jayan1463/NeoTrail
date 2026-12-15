/* eslint-disable @typescript-eslint/no-require-imports -- Ceraph loads development registries lazily. */
import "../services/recording";
import "../services/safety/backgroundSafetyTask";
import { initializeTripSafetyServices } from "../services/safety/tripSafetyMonitor";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { installCeraph } from "@ceraph/react-native-mcp/shim";
import { useEffect } from "react";
import { TrailProvider, useTrail } from "../state/TrailStore";

export default function RootLayout() {
  useEffect(() => initializeTripSafetyServices(), []);
  useEffect(() => {
    installCeraph({
      readTestidConfig: () => {
        if (__DEV__) {
          try {
            const _r = require("../../.ceraph/testid-config.json");
            if (_r && typeof _r === "object") return _r;
          } catch {}
        }
        return null;
      },
      applyHookRegistry: () => {
        if (__DEV__) {
          try {
            const _r = require("../../.ceraph/hooks/_registry");
            if (_r && typeof _r === "object" && "applyHookRegistry" in _r) {
              const _f = _r.applyHookRegistry;
              if (typeof _f === "function") _f();
            }
          } catch {}
        }
      },
      applyCeraphMediaRegistries: () => {
        if (__DEV__) {
          try {
            const _r = require("../../.ceraph/_media-registries");
            if (
              _r &&
              typeof _r === "object" &&
              "applyCeraphMediaRegistries" in _r
            ) {
              const _f = _r.applyCeraphMediaRegistries;
              if (typeof _f === "function") _f();
            }
          } catch {}
        }
      },
    });
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <TrailProvider>
          <Navigation />
        </TrailProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
function Navigation() {
  const { palette: p, isDark } = useTrail();
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: p.background },
        }}
      >
        <Stack.Screen name="add" options={{ presentation: "modal" }} />
        <Stack.Screen
          name="record"
          options={{ presentation: "fullScreenModal" }}
        />
        <Stack.Screen
          name="planner"
          options={{ presentation: "fullScreenModal" }}
        />
      </Stack>
    </>
  );
}
