import { closeScreen } from "../services/navigation/closeScreen";
import { useEffect, useState } from "react";
import { Alert, Share, View } from "react-native";
import { router } from "expo-router";
import { Button, Page, RoundButton, T } from "../components/UI";
import { useTrail } from "../state/TrailStore";
import {
  tripSafetyMonitor,
  handleSafetyNotificationAction,
} from "../services/safety/tripSafetyMonitor";
import { SAFETY_ACTIONS } from "../services/safety/notificationService";
import { bleRelay } from "../services/ble/bleRelay";
import type { NearbySafetyAlert } from "../services/ble/bleRelay";
import type { TripSafetySession } from "../services/safety/safetyTypes";
import { SAFETY_FEATURES } from "../features/safety-core/safetyFeatureRegistry";

export default function Safety() {
  const { palette: p } = useTrail();
  const [session, setSession] = useState<TripSafetySession | null>(null),
    [nearby, setNearby] = useState<NearbySafetyAlert[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => tripSafetyMonitor.subscribe(setSession), []);
  useEffect(
    () =>
      bleRelay.addNearbyAlertListener((alert) =>
        setNearby((items) =>
          [alert, ...items.filter((a) => a.alertId !== alert.alertId)].slice(
            0,
            20,
          ),
        ),
      ),
    [],
  );
  async function action(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      setMessage("Updated");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      title="Safety centre"
      actions={
        <RoundButton
          name="close"
          label="Close safety centre"
          onPress={() => closeScreen("/map")}
        />
      }
    >
      <View
        style={{
          padding: 20,
          borderRadius: 26,
          backgroundColor: p.surface,
          gap: 12,
        }}
      >
        <T style={{ fontSize: 23, fontWeight: "700" }}>
          {session?.active
            ? "Trip monitoring active"
            : "Ready for your next trek"}
        </T>
        <T style={{ color: p.muted, lineHeight: 23 }}>
          {session?.active
            ? `${session.destinationName}\nExpected arrival ${new Date(session.plannedArrivalAt).toLocaleTimeString()}\n${session.rests.filter((r) => !r.endedAt).length} planned rest stops`
            : "Follow a saved route, start recording and enable trip safety checks. Arrival and prolonged-stop checks can repeat notifications and escalate to nearby Bluetooth peers."}
        </T>
        <T style={{ color: p.muted, fontSize: 13 }}>
          Bluetooth alerts reach participating nearby devices. They do not
          contact emergency services.
        </T>
      </View>
      <View style={{ gap: 12, marginVertical: 20 }}>
        {session?.active && (
          <>
            <Button
              title="Add 15-minute rest"
              disabled={busy}
              onPress={() =>
                void action(() =>
                  tripSafetyMonitor.addRest({
                    durationMinutes: 15,
                    location: session.lastLocation,
                  }),
                )
              }
            />
            <Button
              title="End rest"
              secondary
              disabled={busy}
              onPress={() => void action(() => tripSafetyMonitor.endRest())}
            />
            {session.currentAlert && (
              <>
                <T style={{ color: p.accent }}>
                  Safety check: {session.currentAlert.reason}
                </T>
                <Button
                  title="I'm OK"
                  onPress={() =>
                    void action(() =>
                      handleSafetyNotificationAction(
                        SAFETY_ACTIONS.OK,
                        session.currentAlert?.id,
                      ),
                    )
                  }
                />
              </>
            )}
            <Button
              title="Request nearby help"
              secondary
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  "Request nearby help?",
                  "Start a safety alert. Participating Bluetooth peers may receive your coordinates after escalation.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Start alert",
                      onPress: () =>
                        void action(() =>
                          tripSafetyMonitor.triggerManualAlert(),
                        ),
                    },
                  ],
                )
              }
            />
            <Button
              title="Share my coordinates"
              secondary
              onPress={() =>
                void Share.share({
                  message: `My NeoTrail location: ${session.lastLocation.latitude}, ${session.lastLocation.longitude}\nhttps://maps.apple.com/?ll=${session.lastLocation.latitude},${session.lastLocation.longitude}`,
                })
              }
            />
            <Button
              title="End safety monitoring"
              secondary
              disabled={busy}
              onPress={() => void action(() => tripSafetyMonitor.stop())}
            />
          </>
        )}
        <Button
          title="Listen for nearby alerts"
          secondary
          disabled={busy}
          onPress={() => void action(() => bleRelay.startReceivingAsync())}
        />
        <Button
          title="Stop listening"
          secondary
          disabled={busy}
          onPress={() => void action(() => bleRelay.stopReceivingAsync())}
        />
        <Button
          title="Trekking control centre"
          onPress={() => router.push("/operations")}
        />
      </View>
      {!!message && <T accessibilityLiveRegion="polite">{message}</T>}
      {nearby.map((alert) => (
        <View
          key={alert.alertId}
          style={{
            padding: 16,
            backgroundColor: p.raised,
            borderRadius: 20,
            marginVertical: 8,
          }}
        >
          <T>Nearby alert · {alert.reason}</T>
          <T>
            {alert.latitude.toFixed(5)}, {alert.longitude.toFixed(5)} ·{" "}
            {new Date(alert.receivedAt).toLocaleTimeString()}
          </T>
        </View>
      ))}
      <T style={{ fontWeight: "700", fontSize: 22, marginVertical: 18 }}>
        TrailGuard capabilities
      </T>
      {SAFETY_FEATURES.map((feature) => (
        <View
          key={feature.id}
          style={{
            padding: 18,
            borderRadius: 22,
            backgroundColor: p.surface,
            marginBottom: 12,
            gap: 7,
          }}
        >
          <T style={{ fontWeight: "700" }}>{feature.title}</T>
          <T style={{ color: p.accent, fontSize: 12 }}>
            {feature.statusLabel === "Active"
              ? "Available when permissions and hardware are enabled"
              : feature.statusLabel}
          </T>
          <T style={{ color: p.muted, lineHeight: 22 }}>
            {feature.description}
          </T>
        </View>
      ))}
    </Page>
  );
}
