"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import {
  createAttachment,
  deleteAttachment,
  getAttachment,
  logAudit,
} from "@/lib/repo";
import { attachmentLimit, destroyStoredAttachment, storeAttachment } from "@/lib/storage";
import type { AttachmentEntity } from "@/lib/types";

const WRITE_PERMISSION: Record<AttachmentEntity, string> = {
  client: "clients.write",
  invoice: "invoices.write",
  expense: "expenses.write",
  ticket: "support.write",
};

const ENTITIES: AttachmentEntity[] = ["client", "invoice", "expense", "ticket"];

export async function uploadAttachmentAction(form: FormData) {
  const target = String(form.get("target") ?? "");
  const [entityType, entityId, ...labelParts] = target.split("|");
  const entityLabel = labelParts.join("|") || "Record";

  if (!ENTITIES.includes(entityType as AttachmentEntity) || !entityId) {
    redirect("/documents?error=target");
  }

  const kind = entityType as AttachmentEntity;
  const user = await requirePermission(WRITE_PERMISSION[kind]);
  const file = form.get("file");

  if (!(file instanceof File) || file.size === 0) {
    redirect("/documents?error=file");
  }
  if (file.size > attachmentLimit()) {
    redirect("/documents?error=size");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let stored;
  try {
    stored = await storeAttachment({
      base64: buffer.toString("base64"),
      name: file.name.slice(0, 120),
      mimeType: file.type || "application/octet-stream",
    });
  } catch {
    // A failed remote upload must never be recorded as a stored document.
    redirect("/documents?error=upload");
  }

  const attachment = await createAttachment({
    userId: user.id,
    uploadedBy: user.name,
    entityType: kind,
    entityId,
    entityLabel,
    name: file.name.slice(0, 120),
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    data: stored.data,
    storage: stored.driver,
    url: stored.url,
    publicId: stored.publicId,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "documents",
    action: "upload",
    recordId: attachment.id,
    message: `Uploaded ${file.name} to ${entityLabel}`,
  });

  revalidatePath("/", "layout");
  redirect("/documents?saved=1");
}

export async function deleteAttachmentAction(form: FormData) {
  const attachmentId = String(form.get("id") ?? "");
  const attachment = await getAttachment(attachmentId);
  if (!attachment) redirect("/documents");

  const user = await requirePermission(WRITE_PERMISSION[attachment.entityType]);
  await destroyStoredAttachment({
    driver: attachment.storage ?? "database",
    publicId: attachment.publicId ?? null,
  });
  await deleteAttachment(attachmentId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "documents",
    action: "delete",
    recordId: attachmentId,
    message: `Deleted ${attachment.name}`,
  });
  revalidatePath("/", "layout");
  redirect("/documents?deleted=1");
}
