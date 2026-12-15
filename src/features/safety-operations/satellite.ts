export type SatelliteDelivery =
  "confirmed" | "pending" | "failed" | "unavailable";

export interface SatelliteMessage {
  id: string;
  text: string;
  createdAt: string;
  latitude?: number;
  longitude?: number;
}

export interface SatelliteReceipt {
  messageId: string;
  delivery: Exclude<SatelliteDelivery, "unavailable">;
  provider: string;
  updatedAt: string;
  providerReference?: string;
  detail?: string;
}

export interface SatelliteProvider {
  id: string;
  availability(): Promise<{ available: boolean; reason?: string }>;
  send(message: SatelliteMessage): Promise<SatelliteReceipt>;
  checkDelivery?(messageId: string): Promise<SatelliteReceipt>;
}

export type SatelliteResult =
  | { delivery: "unavailable"; reason: string }
  | { delivery: "failed"; reason: string; receipt?: SatelliteReceipt }
  | { delivery: "pending" | "confirmed"; receipt: SatelliteReceipt };

function validReceipt(
  receipt: SatelliteReceipt,
  messageId: string,
  providerId: string,
): boolean {
  return (
    receipt.messageId === messageId &&
    receipt.provider === providerId &&
    ["confirmed", "pending", "failed"].includes(receipt.delivery) &&
    Number.isFinite(Date.parse(receipt.updatedAt)) &&
    (receipt.delivery !== "confirmed" ||
      Boolean(receipt.providerReference?.trim()))
  );
}

function fromReceipt(
  receipt: SatelliteReceipt,
  messageId: string,
  providerId: string,
): SatelliteResult {
  if (!validReceipt(receipt, messageId, providerId)) {
    return {
      delivery: "failed",
      reason: "Provider returned an invalid delivery receipt.",
    };
  }
  if (receipt.delivery === "failed")
    return {
      delivery: "failed",
      reason: receipt.detail || "Provider reported delivery failure.",
      receipt,
    };
  return { delivery: receipt.delivery, receipt };
}

export async function sendSatelliteMessage(
  provider: SatelliteProvider | undefined,
  message: SatelliteMessage,
): Promise<SatelliteResult> {
  if (!provider)
    return {
      delivery: "unavailable",
      reason: "No satellite provider configured.",
    };
  if (
    !message.id.trim() ||
    !message.text.trim() ||
    !Number.isFinite(Date.parse(message.createdAt))
  ) {
    return { delivery: "failed", reason: "Message is incomplete." };
  }
  try {
    const state = await provider.availability();
    if (!state.available)
      return {
        delivery: "unavailable",
        reason: state.reason || "Satellite provider unavailable.",
      };
    return fromReceipt(await provider.send(message), message.id, provider.id);
  } catch {
    return {
      delivery: "failed",
      reason: "Satellite provider could not confirm submission.",
    };
  }
}

export async function checkSatelliteDelivery(
  provider: SatelliteProvider | undefined,
  messageId: string,
): Promise<SatelliteResult> {
  if (!provider?.checkDelivery)
    return {
      delivery: "unavailable",
      reason: "Delivery checks are not supported.",
    };
  try {
    return fromReceipt(
      await provider.checkDelivery(messageId),
      messageId,
      provider.id,
    );
  } catch {
    return {
      delivery: "failed",
      reason: "Delivery status could not be checked.",
    };
  }
}
