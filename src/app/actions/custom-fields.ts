"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import {
  createCustomField,
  deleteCustomField,
  logAudit,
  updateCustomField,
} from "@/lib/repo";
import { isCustomEntity, validateDefinition } from "@/lib/custom-fields";

const revalidate = () => {
  revalidatePath("/", "layout");
};

const back = (query: string) => `/custom-fields?${query}`;

export async function createCustomFieldAction(form: FormData) {
  const user = await requirePermission("custom.write");
  const entity = String(form.get("entity") ?? "");
  const parsed = validateDefinition({
    entity,
    label: String(form.get("label") ?? ""),
    key: String(form.get("key") ?? ""),
    type: String(form.get("type") ?? "text"),
    options: String(form.get("options") ?? ""),
    required: form.get("required") === "on",
    help: String(form.get("help") ?? ""),
  });

  if (!parsed.ok) return redirect(back(`error=${parsed.error}&entity=${entity}`));

  const created = await createCustomField(user.id, parsed.value);
  if (!created.ok) {
    return redirect(back(`error=${created.error}&entity=${entity}`));
  }

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "custom",
    action: "create",
    recordId: created.field.id,
    message: `Added custom field “${created.field.label}” to ${created.field.entity}s`,
  });
  revalidate();
  redirect(back(`saved=created&entity=${created.field.entity}`));
}

/**
 * Renames / retypes an existing field. The storage key never changes, so the
 * answers already saved on records keep working.
 */
export async function updateCustomFieldAction(form: FormData) {
  const user = await requirePermission("custom.write");
  const fieldId = String(form.get("id") ?? "");
  const label = String(form.get("label") ?? "").trim();
  if (label.length < 2) return redirect(back("error=label"));

  const updated = await updateCustomField(fieldId, { label });
  if (!updated.ok) return redirect(back(`error=${updated.error}`));

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "custom",
    action: "update",
    recordId: fieldId,
    message: `Renamed custom field to “${label}”`,
  });
  revalidate();
  redirect(back(`saved=updated&entity=${updated.field.entity}`));
}

export async function deleteCustomFieldAction(form: FormData) {
  const user = await requirePermission("custom.manage");
  const fieldId = String(form.get("id") ?? "");
  const entity = String(form.get("entity") ?? "");
  const removed = await deleteCustomField(fieldId);
  if (!removed) return redirect(back("error=missing"));

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "custom",
    action: "delete",
    recordId: fieldId,
    message: "Deleted a custom field",
  });
  revalidate();
  redirect(back(`saved=deleted&entity=${isCustomEntity(entity) ? entity : ""}`));
}
