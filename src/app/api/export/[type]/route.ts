import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import {
  listClients,
  listDeals,
  listExpenses,
  listInvoices,
  listLeads,
  listPayments,
  listTickets,
} from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PERMISSION: Record<string, string> = {
  invoices: "invoices.read",
  payments: "payments.read",
  expenses: "expenses.read",
  clients: "clients.read",
  leads: "leads.read",
  deals: "deals.read",
  tickets: "support.read",
};

const cell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

function toCsv(rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return "no data\n";
  const headers = Object.keys(rows[0]);
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => cell(row[header])).join(",")),
  ].join("\n");
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ type: string }> },
) {
  const format = new URL(request.url).searchParams.get("format") ?? "csv";
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { type } = await params;
  const permission = PERMISSION[type];
  if (!permission) {
    return new Response("Unknown export", { status: 404 });
  }
  if (!can(user.permissions, permission)) {
    return new Response("Forbidden", { status: 403 });
  }

  let rows: Array<Record<string, unknown>> = [];

  switch (type) {
    case "invoices": {
      const invoices = await listInvoices(user.id);
      rows = invoices.map((invoice) => ({
        number: invoice.number,
        client: invoice.clientName,
        issue_date: invoice.issueDate,
        due_date: invoice.dueDate,
        status: invoice.status,
        subtotal: (invoice.subtotalCents / 100).toFixed(2),
        tax: (invoice.taxCents / 100).toFixed(2),
        total: (invoice.totalCents / 100).toFixed(2),
        paid: (invoice.paidCents / 100).toFixed(2),
        balance: (invoice.balanceCents / 100).toFixed(2),
        currency: user.currency,
      }));
      break;
    }
    case "payments": {
      const payments = await listPayments();
      rows = payments.map((payment) => ({
        paid_at: payment.paidAt.slice(0, 10),
        invoice: payment.invoiceNumber,
        client: payment.clientName,
        kind: payment.kind,
        method: payment.method,
        reference: payment.reference ?? "",
        amount: (payment.amountCents / 100).toFixed(2),
        currency: user.currency,
      }));
      break;
    }
    case "expenses": {
      const expenses = await listExpenses();
      rows = expenses.map((expense) => ({
        spent_at: expense.spentAt,
        category: expense.category,
        vendor: expense.vendor ?? "",
        description: expense.description,
        amount: (expense.amountCents / 100).toFixed(2),
        status: expense.status,
        currency: user.currency,
      }));
      break;
    }
    case "clients": {
      const clients = await listClients(user.id);
      rows = clients.map((client) => ({
        name: client.name,
        company: client.company ?? "",
        email: client.email ?? "",
        phone: client.phone ?? "",
        status: client.status,
        invoiced: (client.invoicedCents / 100).toFixed(2),
        outstanding: (client.outstandingCents / 100).toFixed(2),
        currency: user.currency,
      }));
      break;
    }
    case "leads": {
      const leads = await listLeads();
      rows = leads.map((lead) => ({
        name: lead.name,
        company: lead.company ?? "",
        email: lead.email ?? "",
        phone: lead.phone ?? "",
        source: lead.source,
        status: lead.status,
        priority: lead.priority,
        owner: lead.ownerName ?? "",
        value: (lead.valueCents / 100).toFixed(2),
        follow_up: lead.followUpDate ?? "",
        currency: user.currency,
      }));
      break;
    }
    case "deals": {
      const deals = await listDeals();
      rows = deals.map((deal) => ({
        name: deal.name,
        client: deal.clientName,
        stage: deal.stage,
        value: (deal.valueCents / 100).toFixed(2),
        probability: deal.probability,
        expected_close: deal.expectedCloseDate ?? "",
        owner: deal.ownerName ?? "",
        currency: user.currency,
      }));
      break;
    }
    case "tickets": {
      const tickets = await listTickets();
      rows = tickets.map((ticket) => ({
        subject: ticket.subject,
        client: ticket.clientName,
        status: ticket.status,
        priority: ticket.priority,
        channel: ticket.channel,
        assignee: ticket.assigneeName ?? "",
        sla_due: ticket.slaDueAt ?? "",
        sla_breached: ticket.slaBreached ? "yes" : "no",
        opened: ticket.createdAt.slice(0, 10),
      }));
      break;
    }
    default:
      return new Response("Unknown export", { status: 404 });
  }

  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "xlsx") {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "ClientDesk";
    const sheet = workbook.addWorksheet(type.slice(0, 28));
    const headers = rows.length > 0 ? Object.keys(rows[0]) : ["no_data"];
    sheet.columns = headers.map((header) => ({
      header,
      key: header,
      width: Math.max(14, Math.min(28, header.length + 6)),
    }));
    for (const row of rows) {
      sheet.addRow(
        Object.fromEntries(
          headers.map((header) => {
            const raw = row[header];
            const numeric = typeof raw === "string" && /^-?\d+(\.\d+)?$/.test(raw) && !/^0\d/.test(raw);
            return [header, numeric ? Number(raw) : raw ?? ""];
          }),
        ),
      );
    }
    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEFF3F2" },
    };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    const buffer = await workbook.xlsx.writeBuffer();
    return new Response(buffer as ArrayBuffer, {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${type}-${new Date().toISOString().slice(0, 10)}.xlsx"`,
        "cache-control": "no-store",
      },
    });
  }

  return new Response(toCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
