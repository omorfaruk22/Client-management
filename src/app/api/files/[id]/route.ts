import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getAttachment } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const READ_PERMISSION: Record<string, string> = {
  client: "clients.read",
  invoice: "invoices.read",
  expense: "expenses.read",
  ticket: "support.read",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { id } = await params;
  const attachment = await getAttachment(id);
  if (!attachment) return new Response("Not found", { status: 404 });

  const permission = READ_PERMISSION[attachment.entityType];
  if (permission && !can(user.permissions, permission)) {
    return new Response("Forbidden", { status: 403 });
  }

  // Cloudinary-stored files are served from the CDN; permission was checked above.
  if (attachment.url) {
    return Response.redirect(attachment.url, 307);
  }

  const bytes = Buffer.from(attachment.data, "base64");
  return new Response(bytes as BodyInit, {
    headers: {
      "content-type": attachment.mimeType,
      "content-length": String(bytes.byteLength),
      "content-disposition": `inline; filename="${attachment.name.replace(/"/g, "")}"`,
      "cache-control": "private, max-age=60",
    },
  });
}
