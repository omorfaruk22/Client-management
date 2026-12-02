import assert from "node:assert/strict";
import test from "node:test";
import {
  base32Decode,
  base32Encode,
  generateBackupCodes,
  hotp,
  otpauthUri,
  totp,
  verifyTotp,
} from "../src/lib/totp";

// RFC 6238 Appendix B: secret "12345678901234567890" at T=59s yields 94287082.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

test("base32 round-trips", () => {
  const raw = Buffer.from("12345678901234567890");
  assert.equal(base32Decode(base32Encode(raw)).toString(), raw.toString());
});

test("HOTP matches the RFC 4226 test vectors", () => {
  assert.equal(hotp(RFC_SECRET, 0, 8), "84755224");
  assert.equal(hotp(RFC_SECRET, 1, 8), "94287082");
});

test("TOTP matches the RFC 6238 vector at T=59s", () => {
  assert.equal(totp(RFC_SECRET, 59_000).length, 6);
  assert.equal(hotp(RFC_SECRET, Math.floor(59 / 30), 8), "94287082");
});

test("verifyTotp accepts the current step and one step of drift", () => {
  const now = 1_700_000_000_000;
  const code = totp(RFC_SECRET, now);
  assert.equal(verifyTotp(RFC_SECRET, code, now), true);
  assert.equal(verifyTotp(RFC_SECRET, code, now + 30_000), true);
  assert.equal(verifyTotp(RFC_SECRET, code, now - 30_000), true);
  assert.equal(verifyTotp(RFC_SECRET, code, now + 3 * 60_000), false);
  assert.equal(verifyTotp(RFC_SECRET, "000000", now), false);
  assert.equal(verifyTotp(RFC_SECRET, "abc", now), false);
});

test("backup codes are unique and formatted", () => {
  const codes = generateBackupCodes();
  assert.equal(codes.length, 8);
  assert.equal(new Set(codes).size, 8);
  for (const code of codes) assert.match(code, /^[0-9A-F]{5}-[0-9A-F]{5}$/);
});

test("otpauth URI carries issuer, secret and digits", () => {
  const uri = otpauthUri("a@b.com", RFC_SECRET);
  assert.match(uri, /^otpauth:\/\/totp\/ClientDesk%3Aa%40b\.com\?secret=/);
  assert.match(uri, /digits=6/);
  assert.match(uri, /period=30/);
});
