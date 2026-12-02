"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import {
  createDeal,
  deleteDeal,
  logAudit,
  updateDeal,
  DEAL_STAGES,
} from "@/lib/repo";
import type { DealStage } from "@/lib/types";
import { toCents } from "@/lib/utils";

const revalidate = () => revalidatePath("/", "layout");

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

export async function createDealAction(form: FormData) {
  const user = await requirePermission("deals.write");
  const name = str(form, "name");
  if (!name) redirect("/deals/new?error=name");

  const deal = await createDeal(user.id, {
    name: name!,
    clientId: str(form, "clientId"),
    ownerId: str(form, "ownerId") ?? user.id,
    valueCents: toCents(form.get("value")),
    probability: Number.parseInt(String(form.get("probability") ?? "20"), 10) || 20,
    stage: (str(form, "stage") as DealStage) ?? "prospecting",
    expectedCloseDate: str(form, "expectedCloseDate"),
    source: str(form, "source"),
    competitor: str(form, "competitor"),
    notes: str(form, "notes"),
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "deals",
    action: "create",
    recordId: deal.id,
    message: `Created deal “${deal.name}”`,
  });
  revalidate();
  redirect("/deals");
}

export async function updateDealAction(form: FormData) {
  const user = await requirePermission("deals.write");
  const dealId = String(form.get("id") ?? "");
  const stage = String(form.get("stage") ?? "") as DealStage;
  await updateDeal(dealId, {
    name: str(form, "name") ?? undefined,
    clientId: form.has("clientId") ? str(form, "clientId") : undefined,
    ownerId: form.has("ownerId") ? str(form, "ownerId") : undefined,
    valueCents: form.has("value") ? toCents(form.get("value")) : undefined,
    probability: form.has("probability")
      ? Number.parseInt(String(form.get("probability")), 10)
      : undefined,
    ...(DEAL_STAGES.includes(stage) ? { stage } : {}),
    expectedCloseDate: form.has("expectedCloseDate")
      ? str(form, "expectedCloseDate")
      : undefined,
    competitor: form.has("competitor") ? str(form, "competitor") : undefined,
    notes: form.has("notes") ? str(form, "notes") : undefined,
    lostReason: form.has("lostReason") ? str(form, "lostReason") : undefined,
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "deals",
    action: "update",
    recordId: dealId,
    message: `Updated deal ${str(form, "name") ?? dealId}`,
  });
  revalidate();
  redirect("/deals");
}

export async function setDealStageAction(form: FormData) {
  const user = await requirePermission("deals.write");
  const dealId = String(form.get("id") ?? "");
  const stage = String(form.get("stage") ?? "prospecting") as DealStage;
  const deal = await updateDeal(dealId, {
    stage: DEAL_STAGES.includes(stage) ? stage : "prospecting",
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "deals",
    action: "stage",
    recordId: dealId,
    message: `Deal “${deal?.name ?? dealId}” moved to ${stage}`,
  });
  revalidate();
}

export async function deleteDealAction(form: FormData) {
  const user = await requirePermission("deals.manage");
  const dealId = String(form.get("id") ?? "");
  await deleteDeal(dealId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "deals",
    action: "delete",
    recordId: dealId,
    message: "Deleted a deal",
  });
  revalidate();
  redirect("/deals");
}
