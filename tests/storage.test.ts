import assert from "node:assert/strict";
import test from "node:test";
import {
  CLOUD_ATTACHMENT_LIMIT,
  DATABASE_ATTACHMENT_LIMIT,
  attachmentLimit,
  cloudinaryConfig,
  cloudinarySignature,
  storageDriver,
  storageStatus,
  storeAttachment,
} from "../src/lib/storage";

const clearEnv = () => {
  delete process.env.CLOUDINARY_URL;
  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;
};

test("without credentials the database driver is used and metadata says so", async () => {
  clearEnv();
  assert.equal(cloudinaryConfig(), null);
  assert.equal(storageDriver(), "database");
  assert.equal(attachmentLimit(), DATABASE_ATTACHMENT_LIMIT);

  const payload = Buffer.from("hello clientdesk").toString("base64");
  const stored = await storeAttachment({ base64: payload, name: "note.txt", mimeType: "text/plain" });

  assert.equal(stored.driver, "database");
  assert.equal(stored.data, payload);
  assert.equal(stored.url, null);
  assert.equal(stored.publicId, null);
  assert.equal(Buffer.from(stored.data, "base64").toString(), "hello clientdesk");
});

test("CLOUDINARY_URL is parsed into cloud name, key and secret", () => {
  clearEnv();
  process.env.CLOUDINARY_URL = "cloudinary://123456789:abcDEFsecret@my-cloud";
  assert.deepEqual(cloudinaryConfig(), {
    apiKey: "123456789",
    apiSecret: "abcDEFsecret",
    cloudName: "my-cloud",
  });
  assert.equal(storageDriver(), "cloudinary");
  assert.equal(attachmentLimit(), CLOUD_ATTACHMENT_LIMIT);
  assert.equal(storageStatus().cloudinaryConfigured, true);
  clearEnv();
});

test("three separate CLOUDINARY_* variables work too", () => {
  clearEnv();
  process.env.CLOUDINARY_CLOUD_NAME = "separate";
  process.env.CLOUDINARY_API_KEY = "key";
  process.env.CLOUDINARY_API_SECRET = "secret";
  assert.deepEqual(cloudinaryConfig(), {
    cloudName: "separate",
    apiKey: "key",
    apiSecret: "secret",
  });
  clearEnv();
});

test("partial credentials never enable the remote driver", () => {
  clearEnv();
  process.env.CLOUDINARY_CLOUD_NAME = "only-name";
  process.env.CLOUDINARY_API_KEY = "only-key";
  assert.equal(cloudinaryConfig(), null);
  assert.equal(storageDriver(), "database");
  clearEnv();
});

test("signature is stable, sorted and excludes file/api_key", () => {
  const secret = "test-secret";
  const params = { timestamp: 1600000000, folder: "clientdesk" };

  const expected = require("node:crypto")
    .createHash("sha1")
    .update(`folder=clientdesk&timestamp=1600000000${secret}`)
    .digest("hex");

  assert.equal(cloudinarySignature(params, secret), expected);
  // Order of the input object must not matter.
  assert.equal(
    cloudinarySignature({ folder: "clientdesk", timestamp: 1600000000 }, secret),
    expected,
  );
  // Excluded fields are ignored even if present.
  assert.equal(
    cloudinarySignature({ ...params, api_key: "nope", file: "nope" }, secret),
    expected,
  );
  // A different secret produces a different signature.
  assert.notEqual(cloudinarySignature(params, "other-secret"), expected);
});

test("cloudinary upload signs the request and records the CDN URL", async () => {
  clearEnv();
  process.env.CLOUDINARY_URL = "cloudinary://api-key:api-secret@demo-cloud";

  const calls: Array<{ url: string; init: RequestInit }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(
      JSON.stringify({
        secure_url: "https://res.cloudinary.com/demo-cloud/raw/upload/v1/clientdesk/note.txt",
        public_id: "clientdesk/note.txt",
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const stored = await storeAttachment({
      base64: Buffer.from("cloudinary payload").toString("base64"),
      name: "note.txt",
      mimeType: "text/plain",
    });

    assert.equal(stored.driver, "cloudinary");
    assert.equal(stored.data, "");
    assert.equal(
      stored.url,
      "https://res.cloudinary.com/demo-cloud/raw/upload/v1/clientdesk/note.txt",
    );
    assert.equal(stored.publicId, "clientdesk/note.txt");

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.cloudinary.com/v1_1/demo-cloud/auto/upload");
    assert.equal(calls[0].init.method, "POST");

    const body = calls[0].init.body as FormData;
    assert.equal(body.get("api_key"), "api-key");
    assert.equal(body.get("folder"), "clientdesk");
    const timestamp = String(body.get("timestamp"));
    assert.match(timestamp, /^\d{10}$/);
    // The signature the provider checks must match ours, or uploads 401.
    assert.equal(
      body.get("signature"),
      cloudinarySignature({ folder: "clientdesk", timestamp }, "api-secret"),
    );
    assert.ok(body.get("file"), "the file part must be sent");
  } finally {
    globalThis.fetch = originalFetch;
    clearEnv();
  }
});

test("a rejected cloudinary upload throws instead of falling back silently", async () => {
  clearEnv();
  process.env.CLOUDINARY_URL = "cloudinary://api-key:api-secret@demo-cloud";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response("Invalid Signature", { status: 401 })) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        storeAttachment({
          base64: Buffer.from("x").toString("base64"),
          name: "x.txt",
          mimeType: "text/plain",
        }),
      /Cloudinary upload failed \(HTTP 401\): Invalid Signature/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    clearEnv();
  }
});
