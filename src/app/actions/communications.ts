"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import {
  createArticle,
  createInteraction,
  deleteArticle,
  deleteInteraction,
  logAudit,
  updateArticle,
} from "@/lib/repo";
import type { InteractionType } from "@/lib/types";

const revalidate = () => revalidatePath("/", "layout");

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

const TYPES: InteractionType[] = ["call", "email", "meeting", "whatsapp", "note"];

export async function createInteractionAction(form: FormData) {
  const user = await requirePermission("communications.write");
  const clientId = str(form, "clientId");
  const subject = str(form, "subject");
  if (!clientId) redirect("/communications?error=client");
  if (!subject) redirect("/communications?error=subject");

  const type = String(form.get("type") ?? "call") as InteractionType;
  const duration = Number.parseInt(String(form.get("durationMinutes") ?? ""), 10);

  const interaction = await createInteraction(user.id, user.name, {
    clientId: clientId!,
    type: TYPES.includes(type) ? type : "call",
    subject: subject!,
    body: str(form, "body"),
    occurredAt: str(form, "occurredAt"),
    durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : null,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "communications",
    action: "create",
    recordId: interaction.id,
    message: `Logged ${interaction.type}: ${interaction.subject}`,
  });
  revalidate();
  redirect("/communications?saved=1");
}

export async function deleteInteractionAction(form: FormData) {
  const user = await requirePermission("communications.manage");
  const interactionId = String(form.get("id") ?? "");
  await deleteInteraction(interactionId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "communications",
    action: "delete",
    recordId: interactionId,
    message: "Deleted a communication entry",
  });
  revalidate();
  redirect("/communications");
}

export async function createArticleAction(form: FormData) {
  const user = await requirePermission("kb.write");
  const title = str(form, "title");
  const body = str(form, "body");
  if (!title) redirect("/knowledge?error=title");
  if (!body) redirect("/knowledge?error=body");

  const article = await createArticle(user.id, {
    title: title!,
    category: str(form, "category") ?? "General",
    body: body!,
    published: form.get("published") !== "off",
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "kb",
    action: "create",
    recordId: article.id,
    message: `Published article “${article.title}”`,
  });
  revalidate();
  redirect(`/knowledge/${article.slug}`);
}

export async function updateArticleAction(form: FormData) {
  const user = await requirePermission("kb.write");
  const articleId = String(form.get("id") ?? "");
  const article = await updateArticle(articleId, {
    title: str(form, "title") ?? undefined,
    category: str(form, "category") ?? undefined,
    body: str(form, "body") ?? undefined,
    published: form.has("published") ? form.get("published") === "on" : undefined,
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "kb",
    action: "update",
    recordId: articleId,
    message: `Updated article “${article?.title ?? articleId}”`,
  });
  revalidate();
  redirect(`/knowledge/${article?.slug ?? articleId}`);
}

export async function deleteArticleAction(form: FormData) {
  const user = await requirePermission("kb.manage");
  const articleId = String(form.get("id") ?? "");
  await deleteArticle(articleId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "kb",
    action: "delete",
    recordId: articleId,
    message: "Deleted a knowledge base article",
  });
  revalidate();
  redirect("/knowledge");
}
