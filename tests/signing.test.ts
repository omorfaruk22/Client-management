import assert from "node:assert/strict";
import test from "node:test";
import { signWebhook, verifyWebhookSignature } from "../src/lib/signing";

const secret = "whsec_test_secret";
const body = JSON.stringify({ event: "invoice.created", data: { id: "inv_1" } });
const timestamp = "1796213000";

test("signature is deterministic and hex", () => {
  const first = signWebhook(secret, timestamp, body);
  assert.equal(first, signWebhook(secret, timestamp, body));
  assert.match(first, /^[0-9a-f]{64}$/);
});

test("a different secret or body changes the signature", () => {
  const base = signWebhook(secret, timestamp, body);
  assert.notEqual(base, signWebhook("whsec_other", timestamp, body));
  assert.notEqual(base, signWebhook(secret, timestamp, `${body} `));
  assert.notEqual(base, signWebhook(secret, "1796213001", body));
});

test("verification accepts the real header inside the tolerance", () => {
  const header = `v1=${signWebhook(secret, timestamp, body)}`;
  assert.equal(
    verifyWebhookSignature({ secret, timestamp, body, header, now: 1_796_213_000_000 }),
    true,
  );
});

test("verification rejects tampering, missing v1 prefix and stale timestamps", () => {
  const header = `v1=${signWebhook(secret, timestamp, body)}`;
  assert.equal(verifyWebhookSignature({ secret, timestamp, body: `${body}x`, header }), false);
  assert.equal(verifyWebhookSignature({ secret, timestamp, body, header: header.slice(3) }), false);
  assert.equal(
    verifyWebhookSignature({ secret, timestamp, body, header, now: 1_796_213_000_000 + 10 * 60_000 }),
    false,
  );
});
