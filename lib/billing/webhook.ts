import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export class WebhookVerificationError extends Error {}

const TOLERANCE_SECONDS = 5 * 60;

// Endpoints created before 2026-09-08 sign with the UTF-8 bytes of the full `whsec_…` string;
// newer ones follow Standard Webhooks (base64-decoded payload after the prefix). Try both.
function signingKeys(secret: string): Buffer[] {
  const keys: Buffer[] = [];
  if (secret.startsWith("whsec_")) {
    const decoded = Buffer.from(secret.slice("whsec_".length), "base64");
    if (decoded.length > 0) keys.push(decoded);
  }
  keys.push(Buffer.from(secret, "utf8"));
  return keys;
}

export function verifyWebhook(
  body: string,
  headers: Headers,
  secret: string,
  nowMs: number = Date.now(),
): { id: string; timestamp: number } {
  const id = headers.get("webhook-id");
  const timestampHeader = headers.get("webhook-timestamp");
  const signatureHeader = headers.get("webhook-signature");
  if (!id || !timestampHeader || !signatureHeader) {
    throw new WebhookVerificationError("Missing webhook headers");
  }

  const timestamp = Number(timestampHeader);
  if (!Number.isInteger(timestamp)) throw new WebhookVerificationError("Invalid timestamp");
  if (Math.abs(Math.floor(nowMs / 1000) - timestamp) > TOLERANCE_SECONDS) {
    throw new WebhookVerificationError("Timestamp outside tolerance");
  }

  const provided = signatureHeader
    .split(" ")
    .map((part) => part.split(","))
    .filter(([version, sig]) => version === "v1" && sig)
    .map(([, sig]) => Buffer.from(sig, "base64"));
  if (provided.length === 0) throw new WebhookVerificationError("No v1 signature");

  const payload = `${id}.${timestampHeader}.${body}`;
  for (const key of signingKeys(secret)) {
    const expected = createHmac("sha256", key).update(payload).digest();
    for (const sig of provided) {
      if (sig.length === expected.length && timingSafeEqual(sig, expected)) {
        return { id, timestamp };
      }
    }
  }
  throw new WebhookVerificationError("Signature mismatch");
}
