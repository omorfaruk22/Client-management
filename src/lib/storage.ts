/**
 * Attachment storage.
 *
 * Two drivers, chosen by the environment:
 *  - `cloudinary` — uploads over HTTPS to the Cloudinary upload API (no SDK).
 *  - `database`   — the default: base64 inside the document store, capped at 4 MB.
 *
 * The driver is decided once per upload and recorded on the attachment row, so a
 * workspace can switch providers without breaking anything already stored.
 */

import { createHash } from "node:crypto";

export type StorageDriver = "cloudinary" | "database";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface StoredAttachment {
  driver: StorageDriver;
  /** base64 payload for the database driver, empty string for Cloudinary */
  data: string;
  url: string | null;
  publicId: string | null;
}

/** `CLOUDINARY_URL=cloudinary://key:secret@cloud` or the three separate vars. */
export function cloudinaryConfig(): CloudinaryConfig | null {
  const url = process.env.CLOUDINARY_URL?.trim();
  if (url) {
    const match = url.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
    if (match) {
      return { apiKey: match[1], apiSecret: match[2], cloudName: match[3].replace(/\/$/, "") };
    }
  }
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) return { cloudName, apiKey, apiSecret };
  return null;
}

export function storageDriver(): StorageDriver {
  return cloudinaryConfig() ? "cloudinary" : "database";
}

/** Cloudinary accepts more, but we keep a sane ceiling for a CRM attachment. */
export const DATABASE_ATTACHMENT_LIMIT = 4 * 1024 * 1024;
export const CLOUD_ATTACHMENT_LIMIT = 20 * 1024 * 1024;

export function attachmentLimit(driver: StorageDriver = storageDriver()) {
  return driver === "cloudinary" ? CLOUD_ATTACHMENT_LIMIT : DATABASE_ATTACHMENT_LIMIT;
}

/**
 * Cloudinary signature: SHA-1 of the alphabetically sorted `key=value` pairs
 * (excluding file, api_key and resource_type) followed by the API secret.
 */
export function cloudinarySignature(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const toSign = Object.keys(params)
    .filter((key) => !["file", "api_key", "resource_type", "signature"].includes(key))
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(`${toSign}${apiSecret}`).digest("hex");
}

export function storageStatus() {
  const config = cloudinaryConfig();
  return {
    driver: storageDriver(),
    cloudinaryConfigured: Boolean(config),
    cloudName: config?.cloudName ?? null,
    limitBytes: attachmentLimit(),
  };
}

/**
 * Stores a file. Returns where it went so the caller can persist the metadata.
 * Throws when the upload fails — the caller must surface that, never pretend.
 */
export async function storeAttachment(input: {
  base64: string;
  name: string;
  mimeType: string;
  folder?: string;
}): Promise<StoredAttachment> {
  const config = cloudinaryConfig();
  if (!config) {
    return { driver: "database", data: input.base64, url: null, publicId: null };
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const folder = input.folder ?? "clientdesk";
  const params: Record<string, string> = { folder, timestamp };
  const signature = cloudinarySignature(params, config.apiSecret);

  const form = new FormData();
  const bytes = Buffer.from(input.base64, "base64");
  form.append("file", new Blob([new Uint8Array(bytes)], { type: input.mimeType }), input.name);
  form.append("api_key", config.apiKey);
  form.append("timestamp", timestamp);
  form.append("folder", folder);
  form.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/auto/upload`,
    { method: "POST", body: form },
  );

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`Cloudinary upload failed (HTTP ${response.status}): ${detail}`);
  }

  const payload = (await response.json()) as {
    secure_url?: string;
    url?: string;
    public_id?: string;
  };

  return {
    driver: "cloudinary",
    data: "",
    url: payload.secure_url ?? payload.url ?? null,
    publicId: payload.public_id ?? null,
  };
}

/** Best-effort remote delete; the metadata row is removed either way. */
export async function destroyStoredAttachment(input: {
  driver: StorageDriver;
  publicId: string | null;
}): Promise<boolean> {
  const config = cloudinaryConfig();
  if (input.driver !== "cloudinary" || !config || !input.publicId) return false;

  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = cloudinarySignature({ public_id: input.publicId, timestamp }, config.apiSecret);
  const body = new URLSearchParams({
    public_id: input.publicId,
    timestamp,
    api_key: config.apiKey,
    signature,
  });

  try {
    const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/destroy`, {
      method: "POST",
      body,
    });
    return response.ok;
  } catch {
    return false;
  }
}
