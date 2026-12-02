import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import {
  createClient,
  createLead,
  listClients,
  listLeads,
  logAudit,
} from "@/lib/repo";
import type { ClientStatus, LeadStatus, Priority } from "@/lib/types";
import { toCents } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CLIENT_STATUSES: ClientStatus[] = ["lead", "active", "inactive", "archived"];
const LEAD_STATUSES: LeadStatus[] = ["new", "contacted", "qualified", "proposal", "negotiation", "converted", "lost"];
const PRIORITIES: Priority[] = ["low", "medium", "high"];

type Row = Record<string, string>;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url), 303);
  }

  const form = await request.formData();
  const entity = String(form.get("entity") ?? "");
  const raw = String(form.get("rows") ?? "[]");
  const permission = entity === "clients" ? "clients.write" : "leads.write";

  if (!["clients", "leads"].includes(entity) || !can(user.permissions, permission)) {
    return NextResponse.redirect(new URL("/import?error=permission", request.url), 303);
  }

  let rows: Row[] = [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("not an array");
    rows = parsed.filter((row): row is Row => typeof row === "object" && row !== null);
  } catch {
    return NextResponse.redirect(new URL("/import?error=payload", request.url), 303);
  }

  if (rows.length === 0) {
    return NextResponse.redirect(new URL("/import?error=empty", request.url), 303);
  }
  if (rows.length > 500) {
    return NextResponse.redirect(new URL("/import?error=too-many", request.url), 303);
  }

  let created = 0;
  let skipped = 0;

  if (entity === "clients") {
    const existing = await listClients(user.id);
    const known = new Set(
      existing.flatMap((client) => [client.email?.toLowerCase(), client.name.toLowerCase()]).filter(Boolean) as string[],
    );

    for (const row of rows) {
      const name = (row.name ?? "").trim();
      if (!name) {
        skipped += 1;
        continue;
      }
      const email = (row.email ?? "").trim() || null;
      const key = (email ?? name).toLowerCase();
      if (known.has(key) || known.has(name.toLowerCase())) {
        skipped += 1;
        continue;
      }

      const status = CLIENT_STATUSES.includes((row.status ?? "") as ClientStatus)
        ? ((row.status ?? "") as ClientStatus)
        : "active";

      await createClient(user.id, {
        name,
        company: row.company || null,
        email,
        phone: row.phone || null,
        website: row.website || null,
        address: row.address || null,
        status,
        tags: row.tags || "",
        notes: row.notes || null,
      });
      known.add(key);
      known.add(name.toLowerCase());
      created += 1;
    }
  } else {
    const existing = await listLeads();
    const known = new Set(
      existing.flatMap((lead) => [lead.email?.toLowerCase(), lead.name.toLowerCase()]).filter(Boolean) as string[],
    );

    for (const row of rows) {
      const name = (row.name ?? "").trim();
      if (!name) {
        skipped += 1;
        continue;
      }
      const email = (row.email ?? "").trim() || null;
      const key = (email ?? name).toLowerCase();
      if (known.has(key) || known.has(name.toLowerCase())) {
        skipped += 1;
        continue;
      }

      const status = LEAD_STATUSES.includes((row.status ?? "") as LeadStatus)
        ? ((row.status ?? "") as LeadStatus)
        : "new";
      const priority = PRIORITIES.includes((row.priority ?? "") as Priority)
        ? ((row.priority ?? "") as Priority)
        : "medium";

      await createLead(user.id, {
        name,
        company: row.company || null,
        email,
        phone: row.phone || null,
        source: row.source || "import",
        service: row.service || null,
        valueCents: toCents(row.value ?? "0"),
        priority,
        status,
        followUpDate: row.followUpDate || null,
        notes: row.notes || null,
        ownerId: user.id,
      });
      known.add(key);
      known.add(name.toLowerCase());
      created += 1;
    }
  }

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: entity,
    action: "import",
    recordId: null,
    message: `Imported ${created} ${entity} (${skipped} skipped)`,
  });

  return NextResponse.redirect(
    new URL(`/import?created=${created}&skipped=${skipped}&entity=${entity}`, request.url),
    303,
  );
}
