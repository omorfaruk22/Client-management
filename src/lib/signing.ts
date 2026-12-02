import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Webhook signature: `v1=hex(HMAC-SHA256(secret, `${timestamp}.${rawBody}`))`.
 * Receivers should recompute it and also reject timestamps older than ~5 min
 * to stop replays.
 */
export function signWebhook(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export function verifyWebhookSignature(input: {
  secret: string;
  timestamp: string;
  body: string;
  header: string;
  toleranceSeconds?: number;
  now?: number;
}): boolean {
  const expected = `v1=${signWebhook(input.secret, input.timestamp, input.body)}`;
  const a = Buffer.from(expected);
  const b = Buffer.from(input.header ?? "");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  const tolerance = input.toleranceSeconds ?? 300;
  const seconds = Number.parseInt(input.timestamp, 10);
  if (!Number.isFinite(seconds)) return false;
  return Math.abs((input.now ?? Date.now()) / 1000 - seconds) <= tolerance;
}
