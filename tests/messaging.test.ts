import assert from "node:assert/strict";
import test from "node:test";
import {
  AUDIENCES,
  CHANNELS,
  campaignRecipients,
  channelConfigured,
  channelDefinition,
  normalizePhone,
  recipientName,
  renderTemplate,
} from "../src/lib/messaging";

const client = (overrides: Record<string, unknown>) =>
  ({
    id: "c1",
    userId: "u1",
    name: "Ayesha Rahman",
    company: "Rahman Studio",
    email: "ayesha@example.com",
    phone: "+8801711000111",
    website: null,
    address: null,
    status: "active",
    tags: "",
    notes: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }) as never;

const lead = (overrides: Record<string, unknown>) =>
  ({
    id: "l1",
    userId: "u1",
    ownerId: null,
    ownerName: null,
    name: "Tanvir Hasan",
    company: null,
    email: "tanvir@example.com",
    phone: "01712001234",
    website: null,
    industry: null,
    source: "referral",
    service: null,
    valueCents: 0,
    priority: "medium",
    status: "new",
    followUpDate: null,
    notes: null,
    lostReason: null,
    convertedClientId: null,
    convertedDealId: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }) as never;

test("phone numbers are normalised to E.164-style and junk is rejected", () => {
  assert.equal(normalizePhone("01712 001234"), "+01712001234");
  assert.equal(normalizePhone("+880 1712-001234"), "+8801712001234");
  assert.equal(normalizePhone("(880) 1712 001234"), "+8801712001234");
  assert.equal(normalizePhone("123"), null);
  assert.equal(normalizePhone("not a number"), null);
  assert.equal(normalizePhone(null), null);
});

test("templates merge known fields and leave unknown placeholders intact", () => {
  const vars = { first_name: "Ayesha", name: "Ayesha Rahman" };
  assert.equal(
    renderTemplate("Hi {{first_name}}, thanks {{ name }}!", vars),
    "Hi Ayesha, thanks Ayesha Rahman!",
  );
  assert.equal(renderTemplate("Hello {{company}}", vars), "Hello {{company}}");
  assert.equal(renderTemplate("No fields here", vars), "No fields here");
  assert.equal(recipientName("  Tanvir   Hasan "), "Tanvir");
});

test("every channel declares the env vars it needs and the provider it uses", () => {
  for (const channel of CHANNELS) {
    assert.ok(
      channel.env.length + (channel.anyOf?.length ?? 0) > 0,
      `${channel.key} must declare env vars`,
    );
    assert.ok(channel.provider.length > 0);
    assert.equal(channelDefinition(channel.key).key, channel.key);
  }
  // Nothing is configured in the test environment, so everything must report false.
  for (const channel of CHANNELS) {
    assert.equal(channelConfigured(channel.key), false);
  }
});

test("audiences map to the documented definitions", () => {
  assert.deepEqual(
    AUDIENCES.map((item) => item.key),
    ["clients", "active-clients", "leads"],
  );
});

test("email campaigns only pick recipients with a valid address", () => {
  const clients = [
    client({ id: "c1" }),
    client({ id: "c2", email: null }),
    client({ id: "c3", email: "broken-address" }),
    client({ id: "c4", status: "archived", email: "archived@example.com" }),
  ];
  const recipients = campaignRecipients({
    audience: "clients",
    channel: "email",
    clients,
    leads: [],
  });
  assert.deepEqual(recipients, [{ id: "c1", name: "Ayesha Rahman", to: "ayesha@example.com" }]);
});

test("sms campaigns normalise phones and skip unusable ones", () => {
  const clients = [
    client({ id: "c1" }),
    client({ id: "c2", phone: "123" }),
    client({ id: "c3", phone: null }),
  ];
  const recipients = campaignRecipients({
    audience: "clients",
    channel: "sms",
    clients,
    leads: [],
  });
  assert.deepEqual(recipients, [{ id: "c1", name: "Ayesha Rahman", to: "+8801711000111" }]);
});

test("active-clients excludes inactive and lead audiences exclude closed leads", () => {
  const clients = [
    client({ id: "c1", status: "active" }),
    client({ id: "c2", status: "inactive" }),
  ];
  const activeOnly = campaignRecipients({
    audience: "active-clients",
    channel: "email",
    clients,
    leads: [],
  });
  assert.deepEqual(
    activeOnly.map((row) => row.id),
    ["c1"],
  );

  const leads = [
    lead({ id: "l1", status: "new" }),
    lead({ id: "l2", status: "converted" }),
    lead({ id: "l3", status: "lost" }),
  ];
  const open = campaignRecipients({ audience: "leads", channel: "email", clients: [], leads });
  assert.deepEqual(
    open.map((row) => row.id),
    ["l1"],
  );
});

test("duplicate addresses collapse to one message", () => {
  const clients = [
    client({ id: "c1", email: "same@example.com" }),
    client({ id: "c2", email: "SAME@example.com" }),
  ];
  const recipients = campaignRecipients({
    audience: "clients",
    channel: "email",
    clients,
    leads: [],
  });
  assert.equal(recipients.length, 1);
});
