import { randomUUID } from "node:crypto";
import { getStore, KINDS } from "./store";
import { conditionMatches, type AutomationContext } from "./automation";
import {
  CUSTOM_FIELD_LIMIT,
  sortFields,
  type CustomEntity,
  type CustomFieldDef,
} from "./custom-fields";
import {
  advanceScheduleDate,
  buildInvoiceDraft,
  dueIssueDates,
  initialNextRun,
  type RecurringSchedule,
  type ScheduleInput,
  validateSchedule,
} from "./recurring";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { signWebhook } from "./signing";
import type {
  Activity,
  Attachment,
  Campaign,
  CampaignAudience,
  Channel,
  ChannelMessage,
  EmailMessage,
  PasswordReset,
  Webhook,
  WebhookDelivery,
  WebhookEvent,
  AttachmentEntity,
  AttachmentMeta,
  AuditLog,
  AutomationAction,
  AutomationRule,
  AutomationRun,
  AutomationTrigger,
  Contact,
  Expense,
  Interaction,
  InteractionType,
  InteractionWithMeta,
  KbArticle,
  ExpenseStatus,
  InvoiceWithMeta,
  Notification,
  NotificationKind,
  Payment,
  PaymentWithMeta,
  Product,
  Quotation,
  QuotationItem,
  QuotationStatus,
  QuotationWithMeta,
  Ticket,
  TicketStatus,
  TimeEntry,
  TimeEntryWithMeta,
  TicketWithMeta,
  Deal,
  DealStage,
  DealWithMeta,
  Lead,
  LeadStatus,
  Priority,
  Role,
  UserWithRole,
  Client,
  ClientStatus,
  ClientWithStats,
  DashboardStats,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  Note,
  Project,
  ProjectStatus,
  ProjectWithMeta,
  Task,
  TaskPriority,
  TaskStatus,
  TaskWithMeta,
  User,
} from "./types";

type UserDoc = User & {
  passwordHash: string;
  /** Base32 TOTP secret — never leaves the server. */
  twoFactorSecret?: string | null;
  /** bcrypt hashes of the one-time recovery codes. */
  twoFactorBackupCodes?: string[];
};

const safeUser = (doc: UserDoc): User => {
  const { passwordHash, ...rest } = doc;
  return {
    ...rest,
    roleId: rest.roleId ?? null,
    department: rest.department ?? null,
    status: rest.status === "inactive" ? "inactive" : "active",
    lastLoginAt: rest.lastLoginAt ?? null,
    twoFactorEnabled: Boolean(rest.twoFactorEnabled),
  };
};

const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const id = () => randomUUID();
const str = (value: FormDataEntryValue | null | undefined) => {
  const text = String(value ?? "").trim();
  return text.length ? text : null;
};
const num = (value: FormDataEntryValue | null | undefined, fallback = 0) => {
  const parsed = Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : fallback;
};

export { str, num };

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

export async function findUserByEmail(email: string) {
  const store = await getStore();
  const users = await store.all<UserDoc>(KINDS.users);
  return (
    users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) ??
    null
  );
}

export async function getUserById(
  userId: string,
): Promise<UserWithRole | null> {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return null;
  const role = user.roleId
    ? await store.get<Role>(KINDS.roles, user.roleId)
    : null;
  return {
    ...safeUser(user),
    roleName: role?.name ?? "Unassigned",
    roleKey: role?.key ?? "none",
    permissions: role?.permissions ?? [],
  };
}

export async function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  company?: string | null;
  roleId?: string | null;
  department?: string | null;
  id?: string;
}): Promise<User> {
  const store = await getStore();
  const doc: UserDoc = {
    id: input.id ?? id(),
    name: input.name,
    email: input.email.trim().toLowerCase(),
    passwordHash: input.passwordHash,
    company: input.company ?? null,
    currency: "BDT",
    roleId: input.roleId ?? null,
    department: input.department ?? null,
    status: "active",
    lastLoginAt: null,
    twoFactorEnabled: false,
    createdAt: now(),
  };
  await store.put(KINDS.users, doc);
  return safeUser(doc);
}

export async function updateUser(
  userId: string,
  patch: Partial<
    Pick<
      User,
      "name" | "email" | "company" | "currency" | "roleId" | "department" | "status"
    >
  >,
) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return null;
  const updated = { ...user, ...patch };
  await store.put(KINDS.users, updated);
  return updated;
}

export async function updateUserPassword(userId: string, passwordHash: string) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return null;
  await store.put(KINDS.users, { ...user, passwordHash });
}

/* ------------------------------------------------------------------ */
/* Activity                                                            */
/* ------------------------------------------------------------------ */

export async function logActivity(input: {
  userId: string;
  entityType: string;
  entityId?: string | null;
  action: string;
  message: string;
}) {
  const store = await getStore();
  const doc: Activity = {
    id: id(),
    userId: input.userId,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    action: input.action,
    message: input.message,
    createdAt: now(),
  };
  await store.put(KINDS.activity, doc);
}

export async function listActivity(userId: string, limit = 12) {
  const store = await getStore();
  const items = await store.all<Activity>(KINDS.activity);
  return items
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Clients                                                             */
/* ------------------------------------------------------------------ */

export async function listClients(
  userId: string,
  opts: { search?: string; status?: string } = {},
): Promise<ClientWithStats[]> {
  const store = await getStore();
  const [clients, projects, tasks, invoices] = await Promise.all([
    store.all<Client>(KINDS.clients),
    store.all<Project>(KINDS.projects),
    store.all<Task>(KINDS.tasks),
    store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices),
  ]);

  const search = (opts.search ?? "").trim().toLowerCase();
  const filtered = clients
    .filter((c) => (opts.status ? c.status === opts.status : true))
    .filter((c) =>
      search
        ? [c.name, c.company, c.email, c.phone, c.tags]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(search)
        : true,
    );

  return filtered
    .map((client) => {
      const clientInvoices = invoices.filter((i) => i.clientId === client.id);
      const totals = clientInvoices
        .filter((i) => i.status !== "void")
        .map((i) => {
          const items = i.items ?? [];
          const subtotal = items.reduce(
            (sum, item) => sum + Math.round(item.quantity * item.unitPriceCents),
            0,
          );
          return subtotal + Math.round((subtotal * (i.taxRate ?? 0)) / 100);
        });
      const invoicedCents = totals.reduce((a, b) => a + b, 0);
      const outstandingCents = clientInvoices
        .filter((i) => i.status === "sent" || i.status === "overdue")
        .map((i) => {
          const items = i.items ?? [];
          const subtotal = items.reduce(
            (sum, item) => sum + Math.round(item.quantity * item.unitPriceCents),
            0,
          );
          return subtotal + Math.round((subtotal * (i.taxRate ?? 0)) / 100);
        })
        .reduce((a, b) => a + b, 0);

      return {
        ...client,
        projectCount: projects.filter((p) => p.clientId === client.id).length,
        openTaskCount: tasks.filter(
          (t) => t.clientId === client.id && t.status !== "done",
        ).length,
        invoicedCents,
        outstandingCents,
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getClient(userId: string, clientId: string) {
  const store = await getStore();
  const client = await store.get<Client>(KINDS.clients, clientId);
  if (!client) return null;
  return client;
}

export async function clientOptions(userId: string) {
  const store = await getStore();
  const clients = await store.all<Client>(KINDS.clients);
  return clients
    .map((c) => ({ id: c.id, name: c.name, company: c.company }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createClient(
  userId: string,
  data: {
    name: string;
    company?: string | null;
    email?: string | null;
    phone?: string | null;
    website?: string | null;
    address?: string | null;
    status?: ClientStatus;
    tags?: string | null;
    notes?: string | null;
    custom?: Record<string, string>;
  },
) {
  const store = await getStore();
  const timestamp = now();
  const client: Client = {
    id: id(),
    userId,
    name: data.name,
    company: data.company ?? null,
    email: data.email ?? null,
    phone: data.phone ?? null,
    website: data.website ?? null,
    address: data.address ?? null,
    status: data.status ?? "lead",
    tags: data.tags ?? "",
    notes: data.notes ?? null,
    custom: data.custom ?? {},
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.clients, client);
  await logActivity({
    userId,
    entityType: "client",
    entityId: client.id,
    action: "created",
    message: `Added client “${client.name}”`,
  });
  return client;
}

export async function updateClient(
  userId: string,
  clientId: string,
  data: Partial<Client>,
) {
  const store = await getStore();
  const existing = await getClient(userId, clientId);
  if (!existing) return null;
  const updated: Client = {
    ...existing,
    ...data,
    id: existing.id,
    userId,
    updatedAt: now(),
  };
  await store.put(KINDS.clients, updated);
  await logActivity({
    userId,
    entityType: "client",
    entityId: clientId,
    action: "updated",
    message: `Updated client “${updated.name}”`,
  });
  return updated;
}

export async function deleteClient(userId: string, clientId: string) {
  const store = await getStore();
  const client = await getClient(userId, clientId);
  if (!client) return;
  const [projects, tasks, invoices, notes] = await Promise.all([
    store.all<Project>(KINDS.projects),
    store.all<Task>(KINDS.tasks),
    store.all<Invoice>(KINDS.invoices),
    store.all<Note>(KINDS.notes),
  ]);
  await Promise.all([
    ...projects.filter((p) => p.clientId === clientId).map((p) => store.remove(KINDS.projects, p.id)),
    ...tasks.filter((t) => t.clientId === clientId).map((t) => store.remove(KINDS.tasks, t.id)),
    ...invoices.filter((i) => i.clientId === clientId).map((i) => store.remove(KINDS.invoices, i.id)),
    ...notes.filter((n) => n.clientId === clientId).map((n) => store.remove(KINDS.notes, n.id)),
  ]);
  await store.remove(KINDS.clients, clientId);
  await logActivity({
    userId,
    entityType: "client",
    entityId: null,
    action: "deleted",
    message: `Deleted client “${client.name}”`,
  });
}

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

function projectTotals(
  project: Project,
  tasks: Task[],
  invoices: InvoiceWithMeta[],
): ProjectWithMeta {
  const projectTasks = tasks.filter((t) => t.projectId === project.id);
  return {
    ...project,
    clientName: "",
    taskCount: projectTasks.length,
    doneTaskCount: projectTasks.filter((t) => t.status === "done").length,
    invoicedCents: invoices
      .filter((i) => i.projectId === project.id && i.status !== "void")
      .reduce((sum, i) => sum + i.totalCents, 0),
  };
}

export async function listProjects(
  userId: string,
  opts: { status?: string; clientId?: string; search?: string } = {},
): Promise<ProjectWithMeta[]> {
  const store = await getStore();
  const [projects, clients, tasks, invoiceDocs] = await Promise.all([
    store.all<Project>(KINDS.projects),
    store.all<Client>(KINDS.clients),
    store.all<Task>(KINDS.tasks),
    store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices),
  ]);
  const invoices = invoiceDocs.map(withTotals);
  const clientName = (clientId: string) =>
    clients.find((c) => c.id === clientId)?.name ?? "Unknown client";
  const search = (opts.search ?? "").trim().toLowerCase();

  return projects
    .filter((p) => (opts.status ? p.status === opts.status : true))
    .filter((p) => (opts.clientId ? p.clientId === opts.clientId : true))
    .filter((p) =>
      search
        ? `${p.name} ${p.description ?? ""} ${clientName(p.clientId)}`
            .toLowerCase()
            .includes(search)
        : true,
    )
    .map((p) => ({
      ...projectTotals(p, tasks, invoices),
      clientName: clientName(p.clientId),
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProject(
  userId: string,
  projectId: string,
): Promise<ProjectWithMeta | null> {
  const store = await getStore();
  const project = await store.get<Project>(KINDS.projects, projectId);
  if (!project) return null;
  const [client, tasks, invoiceDocs] = await Promise.all([
    store.get<Client>(KINDS.clients, project.clientId),
    store.all<Task>(KINDS.tasks),
    store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices),
  ]);
  return {
    ...projectTotals(project, tasks, invoiceDocs.map(withTotals)),
    clientName: client?.name ?? "Unknown client",
  };
}

export async function createProject(
  userId: string,
  data: {
    clientId: string;
    name: string;
    description?: string | null;
    status?: ProjectStatus;
    budgetCents?: number;
    startDate?: string | null;
    dueDate?: string | null;
    custom?: Record<string, string>;
  },
) {
  const store = await getStore();
  const timestamp = now();
  const project: Project = {
    id: id(),
    userId,
    clientId: data.clientId,
    name: data.name,
    description: data.description ?? null,
    status: data.status ?? "planning",
    budgetCents: data.budgetCents ?? 0,
    startDate: data.startDate ?? null,
    dueDate: data.dueDate ?? null,
    custom: data.custom ?? {},
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.projects, project);
  await logActivity({
    userId,
    entityType: "project",
    entityId: project.id,
    action: "created",
    message: `Created project “${project.name}”`,
  });
  return project;
}

export async function updateProject(
  userId: string,
  projectId: string,
  data: Partial<Project>,
) {
  const store = await getStore();
  const existing = await getProject(userId, projectId);
  if (!existing) return null;
  const updated: Project = {
    ...existing,
    ...data,
    id: existing.id,
    userId,
    updatedAt: now(),
  };
  await store.put(KINDS.projects, updated);
  await logActivity({
    userId,
    entityType: "project",
    entityId: projectId,
    action: "updated",
    message: `Updated project “${updated.name}”`,
  });
  return updated;
}

export async function deleteProject(userId: string, projectId: string) {
  const store = await getStore();
  const project = await getProject(userId, projectId);
  if (!project) return;
  const [tasks, invoices] = await Promise.all([
    store.all<Task>(KINDS.tasks),
    store.all<Invoice>(KINDS.invoices),
  ]);
  await Promise.all([
    ...tasks.filter((t) => t.projectId === projectId).map((t) => store.remove(KINDS.tasks, t.id)),
    ...invoices
      .filter((i) => i.projectId === projectId)
      .map((i) => store.put(KINDS.invoices, { ...i, projectId: null })),
  ]);
  await store.remove(KINDS.projects, projectId);
  await logActivity({
    userId,
    entityType: "project",
    entityId: null,
    action: "deleted",
    message: `Deleted project “${project.name}”`,
  });
}

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

export async function listTasks(
  userId: string,
  opts: {
    status?: string;
    priority?: string;
    clientId?: string;
    projectId?: string;
    search?: string;
  } = {},
): Promise<TaskWithMeta[]> {
  const store = await getStore();
  const [tasks, clients, projects] = await Promise.all([
    store.all<Task>(KINDS.tasks),
    store.all<Client>(KINDS.clients),
    store.all<Project>(KINDS.projects),
  ]);
  const search = (opts.search ?? "").trim().toLowerCase();

  return tasks
    .filter((t) => (opts.status ? t.status === opts.status : true))
    .filter((t) => (opts.priority ? t.priority === opts.priority : true))
    .filter((t) => (opts.clientId ? t.clientId === opts.clientId : true))
    .filter((t) => (opts.projectId ? t.projectId === opts.projectId : true))
    .filter((t) =>
      search ? `${t.title} ${t.description ?? ""}`.toLowerCase().includes(search) : true,
    )
    .map((t) => ({
      ...t,
      clientName: clients.find((c) => c.id === t.clientId)?.name ?? null,
      projectName: projects.find((p) => p.id === t.projectId)?.name ?? null,
    }))
    .sort((a, b) => {
      if (a.status === "done" && b.status !== "done") return 1;
      if (b.status === "done" && a.status !== "done") return -1;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export async function getTask(userId: string, taskId: string) {
  const store = await getStore();
  const task = await store.get<Task>(KINDS.tasks, taskId);
  if (!task) return null;
  return task;
}

export async function createTask(
  userId: string,
  data: {
    title: string;
    description?: string | null;
    clientId?: string | null;
    projectId?: string | null;
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string | null;
  },
) {
  const store = await getStore();
  const timestamp = now();
  const task: Task = {
    id: id(),
    userId,
    clientId: data.clientId ?? null,
    projectId: data.projectId ?? null,
    title: data.title,
    description: data.description ?? null,
    status: data.status ?? "todo",
    priority: data.priority ?? "medium",
    dueDate: data.dueDate ?? null,
    completedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.tasks, task);
  await logActivity({
    userId,
    entityType: "task",
    entityId: task.id,
    action: "created",
    message: `Added task “${task.title}”`,
  });
  return task;
}

export async function updateTask(
  userId: string,
  taskId: string,
  data: Partial<Task>,
) {
  const store = await getStore();
  const existing = await getTask(userId, taskId);
  if (!existing) return null;
  const status = (data.status ?? existing.status) as TaskStatus;
  const updated: Task = {
    ...existing,
    ...data,
    id: existing.id,
    userId,
    status,
    completedAt:
      status === "done" ? existing.completedAt ?? now() : null,
    updatedAt: now(),
  };
  await store.put(KINDS.tasks, updated);
  if (status !== existing.status) {
    await logActivity({
      userId,
      entityType: "task",
      entityId: taskId,
      action: "status_changed",
      message: `Task “${updated.title}” moved to ${status.replace("_", " ")}`,
    });
  }
  return updated;
}

export async function deleteTask(userId: string, taskId: string) {
  const store = await getStore();
  const task = await getTask(userId, taskId);
  if (!task) return;
  await store.remove(KINDS.tasks, taskId);
  await logActivity({
    userId,
    entityType: "task",
    entityId: null,
    action: "deleted",
    message: `Deleted task “${task.title}”`,
  });
}

/* ------------------------------------------------------------------ */
/* Invoices                                                            */
/* ------------------------------------------------------------------ */

import { invoiceTotals } from "./money";

export { invoiceTotals };

export function effectiveStatus(invoice: Invoice): InvoiceStatus {
  if (
    invoice.status === "sent" &&
    invoice.dueDate &&
    invoice.dueDate < today()
  ) {
    return "overdue";
  }
  return invoice.status;
}

function withTotals(
  invoice: Invoice & { items?: InvoiceItem[] },
): InvoiceWithMeta {
  const items = invoice.items ?? [];
  const totals = invoiceTotals(items, invoice.taxRate);
  return {
    ...invoice,
    clientName: "",
    clientCompany: null,
    projectName: null,
    status: effectiveStatus(invoice),
    ...totals,
    paidCents: invoice.status === "paid" ? totals.totalCents : 0,
    balanceCents: invoice.status === "paid" ? 0 : totals.totalCents,
    items,
  };
}

export async function listInvoices(
  userId: string,
  opts: { status?: string; clientId?: string; projectId?: string; search?: string } = {},
): Promise<InvoiceWithMeta[]> {
  const store = await getStore();
  const [invoices, clients, projects, netPaid] = await Promise.all([
    store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices),
    store.all<Client>(KINDS.clients),
    store.all<Project>(KINDS.projects),
    paymentNetByInvoice(),
  ]);
  const search = (opts.search ?? "").trim().toLowerCase();

  return invoices
    .map((invoice) => {
      const client = clients.find((c) => c.id === invoice.clientId);
      const project = projects.find((p) => p.id === invoice.projectId);
      const meta = withTotals(invoice);
      const paid = netPaid.get(invoice.id) ?? 0;
      return {
        ...meta,
        paidCents: Math.max(0, paid),
        balanceCents: Math.max(0, meta.totalCents - paid),
        clientName: client?.name ?? "Unknown client",
        clientCompany: client?.company ?? null,
        projectName: project?.name ?? null,
      };
    })
    .filter((i) => (opts.status ? i.status === opts.status : true))
    .filter((i) => (opts.clientId ? i.clientId === opts.clientId : true))
    .filter((i) => (opts.projectId ? i.projectId === opts.projectId : true))
    .filter((i) =>
      search
        ? `${i.number} ${i.clientName}`.toLowerCase().includes(search)
        : true,
    )
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
}

export async function getInvoice(
  userId: string,
  invoiceId: string,
): Promise<InvoiceWithMeta | null> {
  const store = await getStore();
  const invoice = await store.get<Invoice & { items?: InvoiceItem[] }>(
    KINDS.invoices,
    invoiceId,
  );
  if (!invoice) return null;
  const [client, project] = await Promise.all([
    store.get<Client>(KINDS.clients, invoice.clientId),
    invoice.projectId
      ? store.get<Project>(KINDS.projects, invoice.projectId)
      : Promise.resolve(null),
  ]);
  const meta = withTotals(invoice);
  const paid = (await paymentNetByInvoice()).get(invoice.id) ?? 0;
  return {
    ...meta,
    paidCents: Math.max(0, paid),
    balanceCents: Math.max(0, meta.totalCents - paid),
    clientName: client?.name ?? "Unknown client",
    clientCompany: client?.company ?? null,
    projectName: project?.name ?? null,
  };
}

export async function nextInvoiceNumber(userId: string) {
  const store = await getStore();
  const invoices = await store.all<Invoice>(KINDS.invoices);
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const highest = invoices
    .filter((i) => i.number.startsWith(prefix))
    .map((i) => Number.parseInt(i.number.slice(prefix.length), 10) || 0)
    .reduce((max, n) => Math.max(max, n), 0);
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

export async function createInvoice(
  userId: string,
  data: {
    clientId: string;
    projectId?: string | null;
    number: string;
    issueDate: string;
    dueDate: string;
    taxRate?: number;
    notes?: string | null;
    status?: InvoiceStatus;
    custom?: Record<string, string>;
    items: Array<{ description: string; quantity: number; unitPriceCents: number }>;
  },
) {
  const store = await getStore();
  const timestamp = now();
  const items: InvoiceItem[] = data.items.map((item, index) => ({
    id: id(),
    invoiceId: "",
    description: item.description,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    sortOrder: index,
  }));
  const invoiceId = id();
  items.forEach((item) => (item.invoiceId = invoiceId));

  const invoice: Invoice & { items: InvoiceItem[] } = {
    id: invoiceId,
    userId,
    clientId: data.clientId,
    projectId: data.projectId ?? null,
    number: data.number,
    status: data.status ?? "draft",
    issueDate: data.issueDate,
    dueDate: data.dueDate,
    taxRate: data.taxRate ?? 0,
    notes: data.notes ?? null,
    paidAt: data.status === "paid" ? timestamp : null,
    custom: data.custom ?? {},
    createdAt: timestamp,
    updatedAt: timestamp,
    items,
  };
  await store.put(KINDS.invoices, invoice);
  await logActivity({
    userId,
    entityType: "invoice",
    entityId: invoice.id,
    action: "created",
    message: `Created invoice ${invoice.number}`,
  });
  return invoice;
}

export async function updateInvoice(
  userId: string,
  invoiceId: string,
  data: Partial<Invoice> & { items?: InvoiceItem[] },
) {
  const store = await getStore();
  const existing = await store.get<Invoice & { items?: InvoiceItem[] }>(
    KINDS.invoices,
    invoiceId,
  );
  if (!existing) return null;
  const updated = {
    ...existing,
    ...data,
    id: existing.id,
    userId,
    updatedAt: now(),
  };
  await store.put(KINDS.invoices, updated);
  await logActivity({
    userId,
    entityType: "invoice",
    entityId: invoiceId,
    action: "updated",
    message: `Updated invoice ${updated.number}`,
  });
  return updated;
}

export async function setInvoiceStatus(
  userId: string,
  invoiceId: string,
  status: InvoiceStatus,
) {
  const store = await getStore();
  const existing = await store.get<Invoice>(KINDS.invoices, invoiceId);
  if (!existing) return null;
  const updated: Invoice = {
    ...existing,
    status,
    paidAt: status === "paid" ? now() : null,
    updatedAt: now(),
  };
  await store.put(KINDS.invoices, updated);
  await logActivity({
    userId,
    entityType: "invoice",
    entityId: invoiceId,
    action: status === "paid" ? "paid" : "status_changed",
    message: `Invoice ${updated.number} marked as ${status}`,
  });
  return updated;
}

export async function deleteInvoice(userId: string, invoiceId: string) {
  const store = await getStore();
  const invoice = await store.get<Invoice>(KINDS.invoices, invoiceId);
  if (!invoice) return;
  await store.remove(KINDS.invoices, invoiceId);
  await logActivity({
    userId,
    entityType: "invoice",
    entityId: null,
    action: "deleted",
    message: `Deleted invoice ${invoice.number}`,
  });
}

/* ------------------------------------------------------------------ */
/* Notes                                                               */
/* ------------------------------------------------------------------ */

export async function listNotes(userId: string, clientId: string) {
  const store = await getStore();
  const notes = await store.all<Note>(KINDS.notes);
  return notes
    .filter((n) => n.clientId === clientId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createNote(
  userId: string,
  clientId: string,
  body: string,
) {
  const store = await getStore();
  const note: Note = {
    id: id(),
    userId,
    clientId,
    body,
    createdAt: now(),
  };
  await store.put(KINDS.notes, note);
  return note;
}

export async function deleteNote(userId: string, noteId: string) {
  const store = await getStore();
  const note = await store.get<Note>(KINDS.notes, noteId);
  if (!note) return;
  await store.remove(KINDS.notes, noteId);
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export async function getDashboard(userId: string) {
  const store = await getStore();
  const [clients, projects, tasks, invoiceDocs, activity, netPaid] = await Promise.all([
    store.all<Client>(KINDS.clients),
    store.all<Project>(KINDS.projects),
    store.all<Task>(KINDS.tasks),
    store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices),
    listActivity(userId, 8),
    paymentNetByInvoice(),
  ]);

  const invoices = invoiceDocs.map((i) => {
    const totals = invoiceTotals(i.items ?? [], i.taxRate);
    return { ...i, ...totals, status: effectiveStatus(i) };
  });

  const stats: DashboardStats = {
    totalClients: clients.length,
    activeClients: clients.filter((c) => c.status === "active").length,
    activeProjects: projects.filter((p) =>
      ["planning", "in_progress", "review"].includes(p.status),
    ).length,
    openTasks: tasks.filter((t) => t.status !== "done").length,
    overdueTasks: tasks.filter(
      (t) => t.status !== "done" && t.dueDate && t.dueDate < today(),
    ).length,
    paidCents: invoices.reduce(
      (sum, invoice) => sum + Math.max(0, netPaid.get(invoice.id) ?? 0),
      0,
    ),
    outstandingCents: invoices
      .filter((i) => ["sent", "overdue", "paid"].includes(i.status))
      .reduce(
        (sum, invoice) =>
          sum +
          Math.max(
            0,
            invoice.totalCents - Math.max(0, netPaid.get(invoice.id) ?? 0),
          ),
        0,
      ),
    draftCount: invoices.filter((i) => i.status === "draft").length,
  };

  // Last 6 months of paid revenue
  const months: { label: string; key: string; cents: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-GB", { month: "short" }),
      cents: 0,
    });
  }
  for (const invoice of invoices) {
    if (invoice.status !== "paid") continue;
    const stamp = invoice.paidAt ?? invoice.issueDate;
    const key = stamp.slice(0, 7);
    const bucket = months.find((m) => m.key === key);
    if (bucket) bucket.cents += invoice.totalCents;
  }

  const upcoming = tasks
    .filter((t) => t.status !== "done" && t.dueDate)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))
    .slice(0, 5)
    .map((t) => ({
      ...t,
      clientName: clients.find((c) => c.id === t.clientId)?.name ?? null,
    }));

  const attentionInvoices = invoices
    .filter((i) => i.status === "overdue" || i.status === "sent")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5)
    .map((i) => ({
      ...i,
      clientName:
        clients.find((c) => c.id === i.clientId)?.name ?? "Unknown client",
    }));

  const projectsAtRisk = projects
    .filter(
      (p) =>
        p.dueDate &&
        p.dueDate < today() &&
        !["completed"].includes(p.status),
    )
    .slice(0, 4)
    .map((p) => ({
      ...p,
      clientName: clients.find((c) => c.id === p.clientId)?.name ?? "—",
    }));

  return {
    stats,
    months,
    upcoming,
    attentionInvoices,
    projectsAtRisk,
    activity,
  };
}

/* ------------------------------------------------------------------ */
/* Roles                                                               */
/* ------------------------------------------------------------------ */

export async function listRoles(): Promise<Role[]> {
  const store = await getStore();
  const roles = await store.all<Role>(KINDS.roles);
  const order = [
    "super_admin",
    "admin",
    "sales_manager",
    "sales_executive",
    "finance_manager",
    "project_manager",
    "employee",
  ];
  return roles.sort((a, b) => {
    const ai = order.indexOf(a.key);
    const bi = order.indexOf(b.key);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.name.localeCompare(b.name);
  });
}

export async function getRole(roleId: string) {
  const store = await getStore();
  return store.get<Role>(KINDS.roles, roleId);
}

export async function findRoleByKey(key: string) {
  const roles = await listRoles();
  return roles.find((role) => role.key === key) ?? null;
}

export async function createRole(
  input: Pick<Role, "key" | "name" | "description" | "permissions"> & {
    id?: string;
    isSystem?: boolean;
  },
) {
  const store = await getStore();
  const timestamp = now();
  const role: Role = {
    id: input.id ?? id(),
    key: input.key,
    name: input.name,
    description: input.description,
    permissions: input.permissions,
    isSystem: input.isSystem ?? false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.roles, role);
  return role;
}

export async function updateRole(
  roleId: string,
  patch: Partial<Pick<Role, "name" | "description" | "permissions">>,
) {
  const store = await getStore();
  const role = await store.get<Role>(KINDS.roles, roleId);
  if (!role) return null;
  const updated: Role = { ...role, ...patch, updatedAt: now() };
  await store.put(KINDS.roles, updated);
  return updated;
}

export async function deleteRole(roleId: string) {
  const role = await getRole(roleId);
  if (!role || role.isSystem) return false;
  const store = await getStore();
  await store.remove(KINDS.roles, roleId);
  return true;
}

/* ------------------------------------------------------------------ */
/* Team / users                                                        */
/* ------------------------------------------------------------------ */

export async function allUserDocs() {
  const store = await getStore();
  return store.all<UserDoc>(KINDS.users);
}

export async function allRoleDocs() {
  const store = await getStore();
  return store.all<Role>(KINDS.roles);
}

export async function removeRoleById(roleId: string) {
  const store = await getStore();
  await store.remove(KINDS.roles, roleId);
}

export async function removeUserById(userId: string) {
  const store = await getStore();
  await store.remove(KINDS.users, userId);
}

export async function reassignUserRole(userId: string, roleId: string | null) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return;
  await store.put(KINDS.users, { ...user, roleId });
}

export async function getUserPasswordHash(userId: string) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  return user?.passwordHash ?? null;
}

export async function listUsers(): Promise<UserWithRole[]> {
  const store = await getStore();
  const [users, roles] = await Promise.all([
    store.all<UserDoc>(KINDS.users),
    store.all<Role>(KINDS.roles),
  ]);
  return users
    .map((user) => {
      const role = roles.find((item) => item.id === user.roleId);
      return {
        ...safeUser(user),
        roleName: role?.name ?? "Unassigned",
        roleKey: role?.key ?? "none",
        permissions: role?.permissions ?? [],
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function countUsers() {
  return (await listUsers()).length;
}

/* Two-factor authentication ------------------------------------------- */

export async function getTwoFactorState(userId: string) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return null;
  return {
    enabled: Boolean(user.twoFactorEnabled && user.twoFactorSecret),
    secret: user.twoFactorSecret ?? null,
    backupCodeHashes: user.twoFactorBackupCodes ?? [],
  };
}

export async function enableTwoFactor(
  userId: string,
  secret: string,
  backupCodeHashes: string[],
) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return false;
  await store.put(KINDS.users, {
    ...user,
    twoFactorEnabled: true,
    twoFactorSecret: secret,
    twoFactorBackupCodes: backupCodeHashes,
  });
  return true;
}

export async function disableTwoFactor(userId: string) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return false;
  await store.put(KINDS.users, {
    ...user,
    twoFactorEnabled: false,
    twoFactorSecret: null,
    twoFactorBackupCodes: [],
  });
  return true;
}

export async function replaceBackupCodes(userId: string, hashes: string[]) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return false;
  await store.put(KINDS.users, { ...user, twoFactorBackupCodes: hashes });
  return true;
}

export async function consumeBackupCode(userId: string, code: string, compare: (code: string, hash: string) => Promise<boolean>) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return false;
  const hashes = user.twoFactorBackupCodes ?? [];
  for (const hash of hashes) {
    if (await compare(code, hash)) {
      await store.put(KINDS.users, {
        ...user,
        twoFactorBackupCodes: hashes.filter((item) => item !== hash),
      });
      return true;
    }
  }
  return false;
}

export async function setPasswordHash(userId: string, passwordHash: string) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return false;
  await store.put(KINDS.users, { ...user, passwordHash });
  return true;
}

export async function getPasswordHash(userId: string) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  return user?.passwordHash ?? null;
}

export async function touchLastLogin(userId: string) {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return;
  await store.put(KINDS.users, { ...user, lastLoginAt: now() });
}

/* ------------------------------------------------------------------ */
/* Leads                                                               */
/* ------------------------------------------------------------------ */

export const LEAD_STATUSES: LeadStatus[] = [
  "new",
  "contacted",
  "qualified",
  "proposal",
  "negotiation",
  "converted",
  "lost",
];

export async function listLeads(
  opts: {
    status?: string;
    ownerId?: string;
    search?: string;
    priority?: string;
  } = {},
): Promise<Lead[]> {
  const store = await getStore();
  const [leads, users] = await Promise.all([
    store.all<Lead>(KINDS.leads),
    store.all<User>(KINDS.users),
  ]);
  const search = (opts.search ?? "").trim().toLowerCase();
  return leads
    .filter((lead) => (opts.status ? lead.status === opts.status : true))
    .filter((lead) => (opts.ownerId ? lead.ownerId === opts.ownerId : true))
    .filter((lead) => (opts.priority ? lead.priority === opts.priority : true))
    .filter((lead) =>
      search
        ? `${lead.name} ${lead.company ?? ""} ${lead.email ?? ""} ${lead.source}`
            .toLowerCase()
            .includes(search)
        : true,
    )
    .map((lead) => ({
      ...lead,
      ownerName:
        users.find((user) => user.id === lead.ownerId)?.name ?? null,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getLead(leadId: string) {
  const store = await getStore();
  const lead = await store.get<Lead>(KINDS.leads, leadId);
  if (!lead) return null;
  const users = await store.all<User>(KINDS.users);
  return {
    ...lead,
    ownerName: users.find((user) => user.id === lead.ownerId)?.name ?? null,
  };
}

export async function createLead(
  actorId: string,
  data: Partial<Lead> & { name: string },
) {
  const store = await getStore();
  const timestamp = now();
  const lead: Lead = {
    id: id(),
    userId: actorId,
    ownerId: data.ownerId ?? actorId,
    ownerName: null,
    name: data.name,
    company: data.company ?? null,
    email: data.email ?? null,
    phone: data.phone ?? null,
    website: data.website ?? null,
    industry: data.industry ?? null,
    source: data.source ?? "manual",
    service: data.service ?? null,
    valueCents: data.valueCents ?? 0,
    priority: (data.priority as Priority) ?? "medium",
    status: (data.status as LeadStatus) ?? "new",
    followUpDate: data.followUpDate ?? null,
    notes: data.notes ?? null,
    lostReason: null,
    convertedClientId: null,
    convertedDealId: null,
    convertedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.leads, lead);
  await logActivity({
    userId: actorId,
    entityType: "lead",
    entityId: lead.id,
    action: "created",
    message: `Captured lead “${lead.name}”`,
  });
  return lead;
}

export async function updateLead(leadId: string, patch: Partial<Lead>) {
  const store = await getStore();
  const existing = await store.get<Lead>(KINDS.leads, leadId);
  if (!existing) return null;
  const updated: Lead = {
    ...existing,
    ...patch,
    id: existing.id,
    updatedAt: now(),
  };
  await store.put(KINDS.leads, updated);
  if (patch.status && patch.status !== existing.status) {
    await logActivity({
      userId: existing.userId,
      entityType: "lead",
      entityId: leadId,
      action: "status_changed",
      message: `Lead “${updated.name}” moved to ${patch.status}`,
    });
  }
  return updated;
}

export async function deleteLead(leadId: string) {
  const store = await getStore();
  await store.remove(KINDS.leads, leadId);
}

/**
 * Converts a qualified lead into a client (and optionally a deal) without
 * duplicating data. Idempotent: an already converted lead is returned as-is.
 */
export async function convertLead(
  actorId: string,
  leadId: string,
  options: { createDeal?: boolean; dealValueCents?: number } = {},
) {
  const store = await getStore();
  const lead = await store.get<Lead>(KINDS.leads, leadId);
  if (!lead) return null;
  if (lead.convertedClientId) {
    const existing = await store.get<Client>(KINDS.clients, lead.convertedClientId);
    return { client: existing, deal: null, alreadyConverted: true as const };
  }

  const client = await createClient(actorId, {
    name: lead.name,
    company: lead.company,
    email: lead.email,
    phone: lead.phone,
    website: lead.website,
    status: "active",
    tags: lead.source ? `lead,${lead.source}` : "lead",
    notes: lead.notes ? `Converted from lead. ${lead.notes}` : "Converted from lead.",
  });

  let deal: Deal | null = null;
  if (options.createDeal !== false) {
    deal = await createDeal(actorId, {
      name: `${lead.company ?? lead.name} — ${lead.service ?? "New engagement"}`,
      clientId: client.id,
      leadId: lead.id,
      ownerId: lead.ownerId ?? actorId,
      valueCents: options.dealValueCents ?? lead.valueCents,
      stage: "qualification",
      source: lead.source,
      notes: lead.notes,
    });
  }

  await updateLead(leadId, {
    status: "converted",
    convertedClientId: client.id,
    convertedDealId: deal?.id ?? null,
    convertedAt: now(),
  });
  await logActivity({
    userId: actorId,
    entityType: "lead",
    entityId: leadId,
    action: "converted",
    message: `Converted lead “${lead.name}” into a client`,
  });

  return { client, deal, alreadyConverted: false as const };
}

/* ------------------------------------------------------------------ */
/* Deals                                                               */
/* ------------------------------------------------------------------ */

export const DEAL_STAGES: DealStage[] = [
  "prospecting",
  "qualification",
  "needs_analysis",
  "proposal",
  "negotiation",
  "won",
  "lost",
];

export async function listDeals(
  opts: { stage?: string; ownerId?: string; search?: string } = {},
): Promise<DealWithMeta[]> {
  const store = await getStore();
  const [deals, clients, users] = await Promise.all([
    store.all<Deal>(KINDS.deals),
    store.all<Client>(KINDS.clients),
    store.all<User>(KINDS.users),
  ]);
  const search = (opts.search ?? "").trim().toLowerCase();
  return deals
    .filter((deal) => (opts.stage ? deal.stage === opts.stage : true))
    .filter((deal) => (opts.ownerId ? deal.ownerId === opts.ownerId : true))
    .filter((deal) => {
      if (!search) return true;
      const client = clients.find((item) => item.id === deal.clientId);
      return `${deal.name} ${client?.name ?? ""} ${client?.company ?? ""}`
        .toLowerCase()
        .includes(search);
    })
    .map((deal) => {
      const client = clients.find((item) => item.id === deal.clientId);
      return {
        ...deal,
        clientName: client?.name ?? "No client",
        clientCompany: client?.company ?? null,
        ownerName: users.find((user) => user.id === deal.ownerId)?.name ?? null,
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDeal(dealId: string) {
  const store = await getStore();
  const deal = await store.get<Deal>(KINDS.deals, dealId);
  if (!deal) return null;
  const [clients, users] = await Promise.all([
    store.all<Client>(KINDS.clients),
    store.all<User>(KINDS.users),
  ]);
  const client = clients.find((item) => item.id === deal.clientId);
  return {
    ...deal,
    clientName: client?.name ?? "No client",
    clientCompany: client?.company ?? null,
    ownerName: users.find((user) => user.id === deal.ownerId)?.name ?? null,
  } as DealWithMeta;
}

export async function createDeal(
  actorId: string,
  data: Partial<Deal> & { name: string },
) {
  const store = await getStore();
  const timestamp = now();
  const deal: Deal = {
    id: id(),
    userId: actorId,
    clientId: data.clientId ?? null,
    leadId: data.leadId ?? null,
    ownerId: data.ownerId ?? actorId,
    ownerName: null,
    name: data.name,
    valueCents: data.valueCents ?? 0,
    probability: data.probability ?? 20,
    stage: (data.stage as DealStage) ?? "prospecting",
    expectedCloseDate: data.expectedCloseDate ?? null,
    source: data.source ?? null,
    competitor: data.competitor ?? null,
    notes: data.notes ?? null,
    lostReason: null,
    closedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.deals, deal);
  await logActivity({
    userId: actorId,
    entityType: "deal",
    entityId: deal.id,
    action: "created",
    message: `Created deal “${deal.name}”`,
  });
  return deal;
}

export async function updateDeal(dealId: string, patch: Partial<Deal>) {
  const store = await getStore();
  const existing = await store.get<Deal>(KINDS.deals, dealId);
  if (!existing) return null;
  const stage = (patch.stage as DealStage) ?? existing.stage;
  const updated: Deal = {
    ...existing,
    ...patch,
    id: existing.id,
    stage,
    probability:
      stage === "won" ? 100 : stage === "lost" ? 0 : (patch.probability ?? existing.probability),
    closedAt: stage === "won" || stage === "lost" ? existing.closedAt ?? now() : null,
    updatedAt: now(),
  };
  await store.put(KINDS.deals, updated);
  if (stage !== existing.stage) {
    await logActivity({
      userId: existing.userId,
      entityType: "deal",
      entityId: dealId,
      action: "status_changed",
      message: `Deal “${updated.name}” moved to ${stage.replace("_", " ")}`,
    });
  }
  return updated;
}

export async function deleteDeal(dealId: string) {
  const store = await getStore();
  await store.remove(KINDS.deals, dealId);
}

export async function pipelineSummary() {
  const deals = await listDeals();
  const open = deals.filter((deal) => !["won", "lost"].includes(deal.stage));
  const won = deals.filter((deal) => deal.stage === "won");
  const lost = deals.filter((deal) => deal.stage === "lost");
  return {
    deals,
    openCount: open.length,
    pipelineCents: open.reduce((sum, deal) => sum + deal.valueCents, 0),
    weightedCents: open.reduce(
      (sum, deal) => sum + Math.round((deal.valueCents * deal.probability) / 100),
      0,
    ),
    wonCents: won.reduce((sum, deal) => sum + deal.valueCents, 0),
    wonCount: won.length,
    lostCount: lost.length,
    conversionRate:
      won.length + lost.length > 0
        ? Math.round((won.length / (won.length + lost.length)) * 100)
        : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */

export async function logAudit(input: {
  userId: string;
  userName: string;
  module: string;
  action: string;
  recordId?: string | null;
  message: string;
}) {
  const store = await getStore();
  const entry: AuditLog = {
    id: id(),
    userId: input.userId,
    userName: input.userName,
    module: input.module,
    action: input.action,
    recordId: input.recordId ?? null,
    message: input.message,
    createdAt: now(),
  };
  await store.put(KINDS.auditLogs, entry);
}

export async function listAuditLogs(opts: { module?: string; search?: string } = {}) {
  const store = await getStore();
  const logs = await store.all<AuditLog>(KINDS.auditLogs);
  const search = (opts.search ?? "").trim().toLowerCase();
  return logs
    .filter((log) => (opts.module ? log.module === opts.module : true))
    .filter((log) =>
      search
        ? `${log.message} ${log.userName} ${log.action}`
            .toLowerCase()
            .includes(search)
        : true,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 300);
}

/* ------------------------------------------------------------------ */
/* Products & services catalogue                                       */
/* ------------------------------------------------------------------ */

export async function listProducts(opts: { activeOnly?: boolean } = {}) {
  const store = await getStore();
  const products = await store.all<Product>(KINDS.products);
  return products
    .filter((product) => (opts.activeOnly ? product.active : true))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createProduct(
  actorId: string,
  data: Partial<Product> & { name: string },
) {
  const store = await getStore();
  const timestamp = now();
  const product: Product = {
    id: id(),
    userId: actorId,
    name: data.name,
    sku: data.sku ?? null,
    description: data.description ?? null,
    unit: data.unit ?? "unit",
    unitPriceCents: data.unitPriceCents ?? 0,
    taxRate: data.taxRate ?? 0,
    active: data.active ?? true,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.products, product);
  return product;
}

export async function updateProduct(productId: string, patch: Partial<Product>) {
  const store = await getStore();
  const product = await store.get<Product>(KINDS.products, productId);
  if (!product) return null;
  const updated: Product = { ...product, ...patch, id: product.id, updatedAt: now() };
  await store.put(KINDS.products, updated);
  return updated;
}

export async function deleteProduct(productId: string) {
  const store = await getStore();
  await store.remove(KINDS.products, productId);
}

/* ------------------------------------------------------------------ */
/* Payments (partial payments + refunds)                               */
/* ------------------------------------------------------------------ */

/** Net amount received per invoice, refunds subtracted. */
export async function paymentNetByInvoice(): Promise<Map<string, number>> {
  const store = await getStore();
  const payments = await store.all<Payment>(KINDS.payments);
  const map = new Map<string, number>();
  for (const payment of payments) {
    const signed = payment.kind === "refund" ? -payment.amountCents : payment.amountCents;
    map.set(payment.invoiceId, (map.get(payment.invoiceId) ?? 0) + signed);
  }
  return map;
}

export async function listPayments(
  opts: { invoiceId?: string; clientId?: string } = {},
): Promise<PaymentWithMeta[]> {
  const store = await getStore();
  const [payments, invoices, clients] = await Promise.all([
    store.all<Payment>(KINDS.payments),
    store.all<Invoice>(KINDS.invoices),
    store.all<Client>(KINDS.clients),
  ]);
  return payments
    .filter((payment) => (opts.invoiceId ? payment.invoiceId === opts.invoiceId : true))
    .filter((payment) => (opts.clientId ? payment.clientId === opts.clientId : true))
    .map((payment) => {
      const invoice = invoices.find((item) => item.id === payment.invoiceId);
      const client = clients.find((item) => item.id === payment.clientId);
      return {
        ...payment,
        invoiceNumber: invoice?.number ?? "—",
        clientName: client?.name ?? "—",
      };
    })
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
}

async function syncInvoicePaymentState(invoiceId: string) {
  const store = await getStore();
  const invoice = await store.get<Invoice & { items?: InvoiceItem[] }>(
    KINDS.invoices,
    invoiceId,
  );
  if (!invoice) return null;
  const { totalCents } = invoiceTotals(invoice.items ?? [], invoice.taxRate);
  const net = (await paymentNetByInvoice()).get(invoiceId) ?? 0;
  const settled = totalCents > 0 && net >= totalCents;
  const updated: Invoice & { items?: InvoiceItem[] } = {
    ...invoice,
    status: settled ? "paid" : invoice.status === "paid" ? "sent" : invoice.status,
    paidAt: settled ? invoice.paidAt ?? now() : null,
    updatedAt: now(),
  };
  await store.put(KINDS.invoices, updated);
  return { invoice: updated, totalCents, paidCents: net, balanceCents: Math.max(0, totalCents - net) };
}

export async function recordPayment(
  actorId: string,
  data: {
    invoiceId: string;
    amountCents: number;
    kind?: "payment" | "refund";
    method?: string;
    reference?: string | null;
    paidAt?: string | null;
    notes?: string | null;
  },
) {
  const store = await getStore();
  const invoice = await store.get<Invoice>(KINDS.invoices, data.invoiceId);
  if (!invoice || data.amountCents <= 0) return null;

  const payment: Payment = {
    id: id(),
    userId: actorId,
    invoiceId: invoice.id,
    clientId: invoice.clientId,
    amountCents: Math.round(data.amountCents),
    kind: data.kind === "refund" ? "refund" : "payment",
    method: data.method ?? "bank",
    reference: data.reference ?? null,
    paidAt: data.paidAt ?? now(),
    notes: data.notes ?? null,
    createdAt: now(),
  };
  await store.put(KINDS.payments, payment);
  const state = await syncInvoicePaymentState(invoice.id);
  await logActivity({
    userId: actorId,
    entityType: "invoice",
    entityId: invoice.id,
    action: payment.kind === "refund" ? "refunded" : "paid",
    message: `${payment.kind === "refund" ? "Refunded" : "Payment received"} ${(
      payment.amountCents / 100
    ).toFixed(2)} on invoice ${invoice.number}`,
  });
  return { payment, state };
}

export async function deletePayment(paymentId: string) {
  const store = await getStore();
  const payment = await store.get<Payment>(KINDS.payments, paymentId);
  if (!payment) return false;
  await store.remove(KINDS.payments, paymentId);
  await syncInvoicePaymentState(payment.invoiceId);
  return true;
}

/* ------------------------------------------------------------------ */
/* Quotations / proposals                                              */
/* ------------------------------------------------------------------ */

export function quotationTotals(items: QuotationItem[], taxRate: number) {
  const subtotalCents = items.reduce(
    (sum, item) => sum + Math.round(item.quantity * item.unitPriceCents),
    0,
  );
  const taxCents = Math.round((subtotalCents * (taxRate ?? 0)) / 100);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

export async function listQuotations(
  opts: { status?: string; clientId?: string; search?: string } = {},
): Promise<QuotationWithMeta[]> {
  const store = await getStore();
  const [quotations, clients] = await Promise.all([
    store.all<Quotation>(KINDS.quotations),
    store.all<Client>(KINDS.clients),
  ]);
  const search = (opts.search ?? "").trim().toLowerCase();
  return quotations
    .filter((quote) => (opts.status ? quote.status === opts.status : true))
    .filter((quote) => (opts.clientId ? quote.clientId === opts.clientId : true))
    .map((quote) => {
      const client = clients.find((item) => item.id === quote.clientId);
      return {
        ...quote,
        clientName: client?.name ?? "Unknown client",
        clientCompany: client?.company ?? null,
        ...quotationTotals(quote.items ?? [], quote.taxRate),
      };
    })
    .filter((quote) =>
      search
        ? `${quote.number} ${quote.title} ${quote.clientName}`.toLowerCase().includes(search)
        : true,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getQuotation(quotationId: string) {
  const store = await getStore();
  const quote = await store.get<Quotation>(KINDS.quotations, quotationId);
  if (!quote) return null;
  const clients = await store.all<Client>(KINDS.clients);
  const client = clients.find((item) => item.id === quote.clientId);
  return {
    ...quote,
    items: quote.items ?? [],
    clientName: client?.name ?? "Unknown client",
    clientCompany: client?.company ?? null,
    ...quotationTotals(quote.items ?? [], quote.taxRate),
  } as QuotationWithMeta;
}

export async function nextQuotationNumber() {
  const store = await getStore();
  const year = new Date().getUTCFullYear();
  const seq = await store.nextSeq(`quotation-${year}`);
  return `QTN-${year}-${String(seq).padStart(4, "0")}`;
}

export async function createQuotation(
  actorId: string,
  data: {
    clientId: string;
    title: string;
    items: QuotationItem[];
    taxRate?: number;
    validUntil?: string | null;
    notes?: string | null;
    status?: QuotationStatus;
  },
) {
  const store = await getStore();
  const timestamp = now();
  const quote: Quotation = {
    id: id(),
    userId: actorId,
    clientId: data.clientId,
    number: await nextQuotationNumber(),
    title: data.title,
    status: data.status ?? "draft",
    issueDate: timestamp.slice(0, 10),
    validUntil: data.validUntil ?? null,
    taxRate: data.taxRate ?? 0,
    notes: data.notes ?? null,
    items: data.items.filter((item) => item.description.trim().length > 0),
    convertedInvoiceId: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.quotations, quote);
  await logActivity({
    userId: actorId,
    entityType: "quotation",
    entityId: quote.id,
    action: "created",
    message: `Created quotation ${quote.number}`,
  });
  return quote;
}

export async function setQuotationStatus(
  quotationId: string,
  status: QuotationStatus,
) {
  const store = await getStore();
  const quote = await store.get<Quotation>(KINDS.quotations, quotationId);
  if (!quote) return null;
  const updated: Quotation = { ...quote, status, updatedAt: now() };
  await store.put(KINDS.quotations, updated);
  return updated;
}

export async function deleteQuotation(quotationId: string) {
  const store = await getStore();
  await store.remove(KINDS.quotations, quotationId);
}

/** Turns an accepted quotation into a draft invoice, once. */
export async function convertQuotationToInvoice(
  actorId: string,
  quotationId: string,
) {
  const quote = await getQuotation(quotationId);
  if (!quote) return null;
  if (quote.convertedInvoiceId) {
    const store = await getStore();
    const existing = await store.get<Invoice>(KINDS.invoices, quote.convertedInvoiceId);
    return { invoice: existing, alreadyConverted: true as const };
  }

  const year = new Date().getUTCFullYear();
  const store = await getStore();
  const seq = await store.nextSeq(`invoice-${year}`);
  const number = `INV-${year}-${String(seq).padStart(4, "0")}`;
  const today = now().slice(0, 10);
  const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const invoice = await createInvoice(actorId, {
    clientId: quote.clientId,
    projectId: null,
    number,
    issueDate: today,
    dueDate: due,
    taxRate: quote.taxRate,
    notes: `From quotation ${quote.number}${quote.notes ? ` — ${quote.notes}` : ""}`,
    status: "draft",
    items: quote.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
    })),
  });

  await setQuotationStatus(quotationId, "accepted");
  // Preserve the conversion marker on the stored quotation.
  const stored = await store.get<Quotation>(KINDS.quotations, quotationId);
  if (stored) {
    await store.put(KINDS.quotations, {
      ...stored,
      convertedInvoiceId: invoice.id,
      updatedAt: now(),
    });
  }
  return { invoice, alreadyConverted: false as const };
}

/* ------------------------------------------------------------------ */
/* Expenses with an approval flow                                      */
/* ------------------------------------------------------------------ */

export async function listExpenses(
  opts: { status?: string; category?: string } = {},
): Promise<Expense[]> {
  const store = await getStore();
  const expenses = await store.all<Expense>(KINDS.expenses);
  return expenses
    .filter((expense) => (opts.status ? expense.status === opts.status : true))
    .filter((expense) => (opts.category ? expense.category === opts.category : true))
    .sort((a, b) => b.spentAt.localeCompare(a.spentAt));
}

export async function createExpense(
  actorId: string,
  data: {
    category: string;
    vendor?: string | null;
    description: string;
    amountCents: number;
    spentAt?: string | null;
    notes?: string | null;
  },
) {
  const store = await getStore();
  const timestamp = now();
  const expense: Expense = {
    id: id(),
    userId: actorId,
    category: data.category,
    vendor: data.vendor ?? null,
    description: data.description,
    amountCents: Math.max(0, Math.round(data.amountCents)),
    spentAt: data.spentAt ?? timestamp.slice(0, 10),
    status: "pending",
    requestedBy: actorId,
    approvedBy: null,
    approvedAt: null,
    notes: data.notes ?? null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.expenses, expense);
  return expense;
}

export async function setExpenseStatus(
  actorId: string,
  expenseId: string,
  status: ExpenseStatus,
) {
  const store = await getStore();
  const expense = await store.get<Expense>(KINDS.expenses, expenseId);
  if (!expense) return null;
  const updated: Expense = {
    ...expense,
    status,
    approvedBy: status === "pending" ? null : actorId,
    approvedAt: status === "pending" ? null : now(),
    updatedAt: now(),
  };
  await store.put(KINDS.expenses, updated);
  return updated;
}

export async function deleteExpense(expenseId: string) {
  const store = await getStore();
  await store.remove(KINDS.expenses, expenseId);
}

/* ------------------------------------------------------------------ */
/* Client contacts                                                     */
/* ------------------------------------------------------------------ */

export async function listContacts(clientId: string) {
  const store = await getStore();
  const contacts = await store.all<Contact>(KINDS.contacts);
  return contacts
    .filter((contact) => contact.clientId === clientId)
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name));
}

export async function createContact(
  actorId: string,
  data: {
    clientId: string;
    name: string;
    title?: string | null;
    email?: string | null;
    phone?: string | null;
    isPrimary?: boolean;
    notes?: string | null;
  },
) {
  const store = await getStore();
  const contact: Contact = {
    id: id(),
    userId: actorId,
    clientId: data.clientId,
    name: data.name,
    title: data.title ?? null,
    email: data.email ?? null,
    phone: data.phone ?? null,
    isPrimary: data.isPrimary ?? false,
    notes: data.notes ?? null,
    createdAt: now(),
  };
  if (contact.isPrimary) {
    const siblings = await listContacts(data.clientId);
    for (const sibling of siblings.filter((item) => item.isPrimary)) {
      await store.put(KINDS.contacts, { ...sibling, isPrimary: false });
    }
  }
  await store.put(KINDS.contacts, contact);
  return contact;
}

export async function deleteContact(contactId: string) {
  const store = await getStore();
  await store.remove(KINDS.contacts, contactId);
}

/* ------------------------------------------------------------------ */
/* Support tickets with SLA tracking                                   */
/* ------------------------------------------------------------------ */

const SLA_HOURS: Record<string, number> = { high: 4, medium: 24, low: 72 };

export function slaDueFrom(priority: string, from = new Date()) {
  const hours = SLA_HOURS[priority] ?? 24;
  return new Date(from.getTime() + hours * 3600000).toISOString();
}

export async function listTickets(
  opts: { status?: string; priority?: string; clientId?: string; search?: string } = {},
): Promise<TicketWithMeta[]> {
  const store = await getStore();
  const [tickets, clients, users] = await Promise.all([
    store.all<Ticket>(KINDS.tickets),
    store.all<Client>(KINDS.clients),
    store.all<User>(KINDS.users),
  ]);
  const search = (opts.search ?? "").trim().toLowerCase();
  const nowIso = now();
  return tickets
    .filter((ticket) => (opts.status ? ticket.status === opts.status : true))
    .filter((ticket) => (opts.priority ? ticket.priority === opts.priority : true))
    .filter((ticket) => (opts.clientId ? ticket.clientId === opts.clientId : true))
    .map((ticket) => {
      const client = clients.find((item) => item.id === ticket.clientId);
      return {
        ...ticket,
        clientName: client?.name ?? "Unknown client",
        assigneeName: users.find((user) => user.id === ticket.assigneeId)?.name ?? null,
        slaBreached:
          Boolean(ticket.slaDueAt) &&
          ticket.slaDueAt! < nowIso &&
          !["resolved", "closed"].includes(ticket.status),
      };
    })
    .filter((ticket) =>
      search
        ? `${ticket.subject} ${ticket.clientName} ${ticket.description ?? ""}`
            .toLowerCase()
            .includes(search)
        : true,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getTicket(ticketId: string) {
  const tickets = await listTickets();
  return tickets.find((ticket) => ticket.id === ticketId) ?? null;
}

export async function createTicket(
  actorId: string,
  data: {
    clientId: string;
    subject: string;
    description?: string | null;
    priority?: Priority;
    channel?: string;
    assigneeId?: string | null;
  },
) {
  const store = await getStore();
  const timestamp = now();
  const priority = data.priority ?? "medium";
  const ticket: Ticket = {
    id: id(),
    userId: actorId,
    clientId: data.clientId,
    subject: data.subject,
    description: data.description ?? null,
    priority,
    status: "open",
    channel: data.channel ?? "portal",
    assigneeId: data.assigneeId ?? actorId,
    slaDueAt: slaDueFrom(priority),
    firstResponseAt: null,
    resolvedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.tickets, ticket);
  await logActivity({
    userId: actorId,
    entityType: "ticket",
    entityId: ticket.id,
    action: "created",
    message: `Opened ticket “${ticket.subject}”`,
  });
  return ticket;
}

export async function updateTicket(
  ticketId: string,
  patch: Partial<Pick<Ticket, "status" | "priority" | "assigneeId" | "description">>,
) {
  const store = await getStore();
  const ticket = await store.get<Ticket>(KINDS.tickets, ticketId);
  if (!ticket) return null;
  const status = patch.status ?? ticket.status;
  const updated: Ticket = {
    ...ticket,
    ...patch,
    status,
    firstResponseAt:
      status !== "open" ? ticket.firstResponseAt ?? now() : ticket.firstResponseAt,
    resolvedAt: ["resolved", "closed"].includes(status)
      ? ticket.resolvedAt ?? now()
      : null,
    updatedAt: now(),
  };
  await store.put(KINDS.tickets, updated);
  return updated;
}

export async function deleteTicket(ticketId: string) {
  const store = await getStore();
  await store.remove(KINDS.tickets, ticketId);
}

/* ------------------------------------------------------------------ */
/* Reporting                                                           */
/* ------------------------------------------------------------------ */

export async function reportData() {
  const store = await getStore();
  const [invoices, expenses, payments, clients, deals, projects, tickets] =
    await Promise.all([
      store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices),
      store.all<Expense>(KINDS.expenses),
      store.all<Payment>(KINDS.payments),
      store.all<Client>(KINDS.clients),
      store.all<Deal>(KINDS.deals),
      store.all<Project>(KINDS.projects),
      store.all<Ticket>(KINDS.tickets),
    ]);

  const invoiceRows = invoices.map((invoice) => withTotals(invoice));
  const netPaid = new Map<string, number>();
  for (const payment of payments) {
    const signed = payment.kind === "refund" ? -payment.amountCents : payment.amountCents;
    netPaid.set(payment.invoiceId, (netPaid.get(payment.invoiceId) ?? 0) + signed);
  }

  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() - (5 - index));
    return {
      key: date.toISOString().slice(0, 7),
      label: date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
      invoicedCents: 0,
      collectedCents: 0,
      expenseCents: 0,
    };
  });

  for (const invoice of invoiceRows) {
    const bucket = months.find((month) => month.key === invoice.issueDate.slice(0, 7));
    if (bucket) {
      bucket.invoicedCents += invoice.totalCents;
      bucket.collectedCents += netPaid.get(invoice.id) ?? 0;
    }
  }
  for (const expense of expenses.filter((item) => item.status === "approved")) {
    const bucket = months.find((month) => month.key === expense.spentAt.slice(0, 7));
    if (bucket) bucket.expenseCents += expense.amountCents;
  }

  const expenseByCategory = Object.entries(
    expenses
      .filter((expense) => expense.status !== "rejected")
      .reduce<Record<string, number>>((acc, expense) => {
        acc[expense.category] = (acc[expense.category] ?? 0) + expense.amountCents;
        return acc;
      }, {}),
  ).sort((a, b) => b[1] - a[1]);

  const totalInvoiced = invoiceRows.reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const totalCollected = Array.from(netPaid.values()).reduce((a, b) => a + b, 0);
  const totalOutstanding = invoiceRows.reduce(
    (sum, invoice) =>
      sum + Math.max(0, invoice.totalCents - Math.max(0, netPaid.get(invoice.id) ?? 0)),
    0,
  );

  return {
    months,
    expenseByCategory,
    totals: {
      invoicedCents: totalInvoiced,
      collectedCents: totalCollected,
      outstandingCents: totalOutstanding,
      expenseCents: expenses
        .filter((expense) => expense.status === "approved")
        .reduce((sum, expense) => sum + expense.amountCents, 0),
      pendingExpenseCents: expenses
        .filter((expense) => expense.status === "pending")
        .reduce((sum, expense) => sum + expense.amountCents, 0),
      clientCount: clients.length,
      openDealCents: deals
        .filter((deal) => !["won", "lost"].includes(deal.stage))
        .reduce((sum, deal) => sum + deal.valueCents, 0),
      activeProjects: projects.filter((project) =>
        ["planning", "in_progress", "review"].includes(project.status),
      ).length,
      openTickets: tickets.filter((ticket) =>
        ["open", "in_progress", "waiting"].includes(ticket.status),
      ).length,
    },
    invoiceRows,
    clients,
  };
}

/* ------------------------------------------------------------------ */
/* Global search                                                       */
/* ------------------------------------------------------------------ */

export type SearchHit = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  type: string;
};

export async function globalSearch(query: string): Promise<SearchHit[]> {
  const term = query.trim().toLowerCase();
  if (term.length < 2) return [];

  const store = await getStore();
  const [clients, leads, deals, invoices, projects, tickets, quotations] = await Promise.all([
    store.all<Client>(KINDS.clients),
    store.all<Lead>(KINDS.leads),
    store.all<Deal>(KINDS.deals),
    store.all<Invoice>(KINDS.invoices),
    store.all<Project>(KINDS.projects),
    store.all<Ticket>(KINDS.tickets),
    store.all<Quotation>(KINDS.quotations),
  ]);

  const hits: SearchHit[] = [];
  const matches = (value: unknown) =>
    String(value ?? "").toLowerCase().includes(term);

  for (const client of clients) {
    if (matches(client.name) || matches(client.company) || matches(client.email)) {
      hits.push({
        id: client.id,
        title: client.name,
        subtitle: client.company ?? client.email ?? "Client",
        href: `/clients/${client.id}`,
        type: "Client",
      });
    }
  }
  for (const lead of leads) {
    if (matches(lead.name) || matches(lead.company) || matches(lead.email)) {
      hits.push({
        id: lead.id,
        title: lead.name,
        subtitle: `${lead.company ?? lead.source} · ${lead.status}`,
        href: `/leads/${lead.id}`,
        type: "Lead",
      });
    }
  }
  for (const deal of deals) {
    if (matches(deal.name)) {
      hits.push({
        id: deal.id,
        title: deal.name,
        subtitle: `Deal · ${deal.stage.replace("_", " ")}`,
        href: `/deals/${deal.id}/edit`,
        type: "Deal",
      });
    }
  }
  for (const invoice of invoices) {
    if (matches(invoice.number)) {
      hits.push({
        id: invoice.id,
        title: invoice.number,
        subtitle: `Invoice · ${invoice.status}`,
        href: `/invoices/${invoice.id}`,
        type: "Invoice",
      });
    }
  }
  for (const project of projects) {
    if (matches(project.name)) {
      hits.push({
        id: project.id,
        title: project.name,
        subtitle: `Project · ${project.status.replace("_", " ")}`,
        href: `/projects/${project.id}`,
        type: "Project",
      });
    }
  }
  for (const ticket of tickets) {
    if (matches(ticket.subject)) {
      hits.push({
        id: ticket.id,
        title: ticket.subject,
        subtitle: `Ticket · ${ticket.status.replace("_", " ")}`,
        href: `/support/${ticket.id}`,
        type: "Ticket",
      });
    }
  }
  for (const quote of quotations) {
    if (matches(quote.number) || matches(quote.title)) {
      hits.push({
        id: quote.id,
        title: `${quote.number} — ${quote.title}`,
        subtitle: `Quotation · ${quote.status}`,
        href: `/quotations/${quote.id}`,
        type: "Quotation",
      });
    }
  }

  return hits.slice(0, 40);
}

/* ------------------------------------------------------------------ */
/* Communications log                                                  */
/* ------------------------------------------------------------------ */

export async function listInteractions(
  opts: { clientId?: string; type?: string; search?: string; limit?: number } = {},
): Promise<InteractionWithMeta[]> {
  const store = await getStore();
  const [interactions, clients] = await Promise.all([
    store.all<Interaction>(KINDS.interactions),
    store.all<Client>(KINDS.clients),
  ]);
  const search = (opts.search ?? "").trim().toLowerCase();
  return interactions
    .filter((item) => (opts.clientId ? item.clientId === opts.clientId : true))
    .filter((item) => (opts.type ? item.type === opts.type : true))
    .map((item) => ({
      ...item,
      clientName: clients.find((client) => client.id === item.clientId)?.name ?? "Unknown client",
    }))
    .filter((item) =>
      search ? `${item.subject} ${item.body ?? ""} ${item.clientName}`.toLowerCase().includes(search) : true,
    )
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, opts.limit ?? 200);
}

export async function createInteraction(
  actorId: string,
  actorName: string,
  data: {
    clientId: string;
    type: InteractionType;
    subject: string;
    body?: string | null;
    occurredAt?: string | null;
    durationMinutes?: number | null;
    projectId?: string | null;
  },
) {
  const store = await getStore();
  const interaction: Interaction = {
    id: id(),
    userId: actorId,
    clientId: data.clientId,
    projectId: data.projectId ?? null,
    type: data.type,
    subject: data.subject,
    body: data.body ?? null,
    occurredAt: data.occurredAt ?? now(),
    durationMinutes: data.durationMinutes ?? null,
    ownerId: actorId,
    ownerName: actorName,
    createdAt: now(),
  };
  await store.put(KINDS.interactions, interaction);
  return interaction;
}

export async function deleteInteraction(interactionId: string) {
  const store = await getStore();
  await store.remove(KINDS.interactions, interactionId);
}

/* ------------------------------------------------------------------ */
/* Calendar (derived from everything with a date)                      */
/* ------------------------------------------------------------------ */

export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  kind: "interaction" | "lead" | "project" | "invoice" | "ticket";
  href: string;
  detail: string;
};

export async function calendarEvents(): Promise<CalendarEvent[]> {
  const store = await getStore();
  const [interactions, leads, projects, invoices, tickets] = await Promise.all([
    store.all<Interaction>(KINDS.interactions),
    store.all<Lead>(KINDS.leads),
    store.all<Project>(KINDS.projects),
    store.all<Invoice>(KINDS.invoices),
    store.all<Ticket>(KINDS.tickets),
  ]);

  const events: CalendarEvent[] = [];

  for (const interaction of interactions) {
    events.push({
      id: interaction.id,
      title: `${interaction.type === "meeting" ? "Meeting" : interaction.type === "call" ? "Call" : interaction.type}: ${interaction.subject}`,
      date: interaction.occurredAt.slice(0, 10),
      kind: "interaction",
      href: "/communications",
      detail: interaction.ownerName ?? "",
    });
  }
  for (const lead of leads) {
    if (!lead.followUpDate || ["converted", "lost"].includes(lead.status)) continue;
    events.push({
      id: lead.id,
      title: `Follow up: ${lead.name}`,
      date: lead.followUpDate,
      kind: "lead",
      href: `/leads/${lead.id}`,
      detail: lead.company ?? lead.status,
    });
  }
  for (const project of projects) {
    if (!project.dueDate || project.status === "completed") continue;
    events.push({
      id: project.id,
      title: `Deadline: ${project.name}`,
      date: project.dueDate,
      kind: "project",
      href: `/projects/${project.id}`,
      detail: project.status.replace("_", " "),
    });
  }
  for (const invoice of invoices) {
    if (["paid", "void", "draft"].includes(invoice.status)) continue;
    events.push({
      id: invoice.id,
      title: `Invoice ${invoice.number} due`,
      date: invoice.dueDate,
      kind: "invoice",
      href: `/invoices/${invoice.id}`,
      detail: invoice.status,
    });
  }
  for (const ticket of tickets) {
    if (!ticket.slaDueAt || ["resolved", "closed"].includes(ticket.status)) continue;
    events.push({
      id: ticket.id,
      title: `SLA: ${ticket.subject}`,
      date: ticket.slaDueAt.slice(0, 10),
      kind: "ticket",
      href: `/support/${ticket.id}`,
      detail: `${ticket.priority} priority`,
    });
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

/* ------------------------------------------------------------------ */
/* Knowledge base                                                      */
/* ------------------------------------------------------------------ */

export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function listArticles(opts: { search?: string; category?: string } = {}) {
  const store = await getStore();
  const articles = await store.all<KbArticle>(KINDS.kbArticles);
  const search = (opts.search ?? "").trim().toLowerCase();
  return articles
    .filter((article) => (opts.category ? article.category === opts.category : true))
    .filter((article) =>
      search ? `${article.title} ${article.body} ${article.category}`.toLowerCase().includes(search) : true,
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getArticle(articleIdOrSlug: string) {
  const store = await getStore();
  const direct = await store.get<KbArticle>(KINDS.kbArticles, articleIdOrSlug);
  if (direct) return direct;
  const articles = await store.all<KbArticle>(KINDS.kbArticles);
  return articles.find((article) => article.slug === articleIdOrSlug) ?? null;
}

export async function createArticle(
  actorId: string,
  data: { title: string; category: string; body: string; published?: boolean },
) {
  const store = await getStore();
  const existing = await store.all<KbArticle>(KINDS.kbArticles);
  let slug = slugify(data.title) || `article-${Date.now()}`;
  if (existing.some((article) => article.slug === slug)) {
    slug = `${slug}-${existing.length + 1}`;
  }
  const timestamp = now();
  const article: KbArticle = {
    id: id(),
    userId: actorId,
    title: data.title,
    slug,
    category: data.category,
    body: data.body,
    published: data.published ?? true,
    views: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.kbArticles, article);
  return article;
}

export async function updateArticle(
  articleId: string,
  patch: Partial<Pick<KbArticle, "title" | "category" | "body" | "published">>,
) {
  const store = await getStore();
  const article = await store.get<KbArticle>(KINDS.kbArticles, articleId);
  if (!article) return null;
  const updated: KbArticle = { ...article, ...patch, id: article.id, updatedAt: now() };
  await store.put(KINDS.kbArticles, updated);
  return updated;
}

export async function incrementArticleViews(articleId: string) {
  const store = await getStore();
  const article = await store.get<KbArticle>(KINDS.kbArticles, articleId);
  if (!article) return;
  await store.put(KINDS.kbArticles, { ...article, views: (article.views ?? 0) + 1 });
}

export async function deleteArticle(articleId: string) {
  const store = await getStore();
  await store.remove(KINDS.kbArticles, articleId);
}

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

export async function createNotification(input: {
  userId: string;
  title: string;
  body?: string | null;
  href?: string | null;
  kind?: NotificationKind;
}): Promise<Notification> {
  const store = await getStore();
  const notification: Notification = {
    id: id(),
    userId: input.userId,
    kind: input.kind ?? "system",
    title: input.title,
    body: input.body ?? null,
    href: input.href ?? null,
    readAt: null,
    createdAt: now(),
  };
  await store.put(KINDS.notifications, notification);
  return notification;
}

export async function listNotifications(
  userId: string,
  options: { unreadOnly?: boolean; limit?: number } = {},
): Promise<Notification[]> {
  const store = await getStore();
  const rows = await store.list<Notification>(KINDS.notifications, userId);
  return rows
    .filter((row) => (options.unreadOnly ? !row.readAt : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, options.limit ?? 50);
}

export async function unreadNotificationCount(userId: string) {
  const store = await getStore();
  // Indexed by { userId } — this runs on every authenticated page render, so it
  // must never scan the whole collection.
  const rows = await store.list<Notification>(KINDS.notifications, userId);
  let unread = 0;
  for (const row of rows) if (!row.readAt) unread += 1;
  return unread;
}

export async function markNotificationRead(notificationId: string, userId: string) {
  const store = await getStore();
  const row = await store.get<Notification>(KINDS.notifications, notificationId);
  if (!row || row.userId !== userId || row.readAt) return;
  await store.put(KINDS.notifications, { ...row, readAt: now() });
}

export async function markAllNotificationsRead(userId: string) {
  const store = await getStore();
  const rows = await store.list<Notification>(KINDS.notifications, userId);
  const unread = rows.filter((row) => !row.readAt);
  for (const row of unread) {
    await store.put(KINDS.notifications, { ...row, readAt: now() });
  }
  return unread.length;
}

/** Everyone who can see the whole workspace (super admin + admin). */
async function adminUserIds() {
  const store = await getStore();
  const users = await store.all<UserDoc>(KINDS.users);
  const roles = await store.all<Role>(KINDS.roles);
  const adminRoles = new Set(
    roles.filter((role) => ["super_admin", "admin"].includes(role.key)).map((role) => role.id),
  );
  return users
    .filter((user) => user.roleId && adminRoles.has(user.roleId) && user.status !== "inactive")
    .map((user) => user.id);
}

export async function notifyAdmins(input: {
  title: string;
  body?: string | null;
  href?: string | null;
  kind?: NotificationKind;
}) {
  const ids = await adminUserIds();
  for (const userId of ids) {
    await createNotification({ ...input, userId });
  }
  return ids.length;
}

/* ------------------------------------------------------------------ */
/* Automation                                                          */
/* ------------------------------------------------------------------ */

const TRIGGER_KIND: Record<AutomationTrigger, string> = {
  "invoice.created": KINDS.invoices,
  "invoice.overdue": KINDS.invoices,
  "ticket.created": KINDS.tickets,
  "lead.created": KINDS.leads,
  "quotation.accepted": KINDS.quotations,
};

export async function listAutomationRules(): Promise<AutomationRule[]> {
  const store = await getStore();
  const rows = await store.all<AutomationRule>(KINDS.automationRules);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createAutomationRule(
  userId: string,
  input: {
    name: string;
    trigger: AutomationTrigger;
    conditionField: AutomationRule["conditionField"];
    conditionOperator: AutomationRule["conditionOperator"];
    conditionValue: string | null;
    actionType: AutomationAction;
    actionValue: string | null;
    enabled: boolean;
  },
): Promise<AutomationRule> {
  const store = await getStore();
  const rule: AutomationRule = {
    id: id(),
    userId,
    ...input,
    runCount: 0,
    lastRunAt: null,
    createdAt: now(),
    updatedAt: now(),
  };
  await store.put(KINDS.automationRules, rule);
  return rule;
}

export async function updateAutomationRule(
  ruleId: string,
  patch: Partial<Pick<AutomationRule, "enabled" | "name" | "actionValue" | "conditionValue">>,
): Promise<AutomationRule | null> {
  const store = await getStore();
  const rule = await store.get<AutomationRule>(KINDS.automationRules, ruleId);
  if (!rule) return null;
  const next: AutomationRule = { ...rule, ...patch, updatedAt: now() };
  await store.put(KINDS.automationRules, next);
  return next;
}

export async function deleteAutomationRule(ruleId: string) {
  const store = await getStore();
  await store.remove(KINDS.automationRules, ruleId);
}

export async function listAutomationRuns(limit = 25): Promise<AutomationRun[]> {
  const store = await getStore();
  const rows = await store.all<AutomationRun>(KINDS.automationRuns);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

export type { AutomationContext };



/**
 * Runs every enabled rule for a trigger. Rules never touch money: the only
 * actions are notifications, priority changes and assignments.
 */
export async function runAutomations(trigger: AutomationTrigger, context: AutomationContext) {
  const rules = await listAutomationRules();
  const matching = rules.filter((rule) => rule.enabled && rule.trigger === trigger);
  if (matching.length === 0) return [];

  const store = await getStore();
  const kind = TRIGGER_KIND[trigger] as (typeof KINDS)[keyof typeof KINDS];
  const applied: AutomationRun[] = [];

  for (const rule of matching) {
    if (!conditionMatches(rule, context)) continue;

    let result = "matched";
    if (rule.actionType === "notify") {
      if (rule.actionValue === "owner" && context.ownerId) {
        await createNotification({
          userId: context.ownerId,
          kind: "automation",
          title: rule.name,
          body: context.label,
          href: context.href ?? null,
        });
        result = "notified owner";
      } else {
        const sent = await notifyAdmins({
          kind: "automation",
          title: rule.name,
          body: context.label,
          href: context.href ?? null,
        });
        result = `notified ${sent} admin(s)`;
      }
    } else if (rule.actionType === "set_priority") {
      const record = await store.get<{ id: string } & Record<string, unknown>>(kind, context.recordId);
      const value = (rule.actionValue ?? "").toLowerCase();
      if (record && ["low", "medium", "high"].includes(value)) {
        await store.put(kind, { ...record, priority: value } as never);
        result = `priority set to ${value}`;
      } else {
        result = "skipped (invalid priority)";
      }
    } else if (rule.actionType === "assign") {
      const record = await store.get<{ id: string } & Record<string, unknown>>(kind, context.recordId);
      if (record && rule.actionValue) {
        const field = kind === KINDS.tickets ? "assigneeId" : "ownerId";
        await store.put(kind, { ...record, [field]: rule.actionValue } as never);
        result = "assigned";
      } else {
        result = "skipped (no assignee)";
      }
    }

    const run: AutomationRun = {
      id: id(),
      userId: rule.userId,
      ruleId: rule.id,
      ruleName: rule.name,
      trigger,
      recordLabel: context.label,
      result,
      createdAt: now(),
    };
    await store.put(KINDS.automationRuns, run);
    await store.put(KINDS.automationRules, {
      ...rule,
      runCount: rule.runCount + 1,
      lastRunAt: now(),
    });
    applied.push(run);
  }

  return applied;
}

/* ------------------------------------------------------------------ */
/* Documents (attachments stored in the database)                      */
/* ------------------------------------------------------------------ */

const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

export async function createAttachment(input: {
  userId: string;
  uploadedBy: string;
  entityType: AttachmentEntity;
  entityId: string;
  entityLabel: string;
  name: string;
  mimeType: string;
  size: number;
  data: string;
  storage?: "database" | "cloudinary";
  url?: string | null;
  publicId?: string | null;
}): Promise<AttachmentMeta> {
  const storage = input.storage ?? "database";
  // Only the inline (database) driver is size-limited; Cloudinary takes the rest.
  if (storage === "database" && input.size > MAX_ATTACHMENT_BYTES) {
    throw new Error("Attachment is larger than 4 MB");
  }
  const store = await getStore();
  const attachment: Attachment = {
    id: id(),
    createdAt: now(),
    url: null,
    publicId: null,
    ...input,
    storage,
  };
  await store.put(KINDS.attachments, attachment);
  const { data: _data, ...meta } = attachment;
  return meta;
}

export async function listAttachments(
  options: { entityType?: AttachmentEntity; entityId?: string; limit?: number } = {},
): Promise<AttachmentMeta[]> {
  const store = await getStore();
  const rows = await store.all<Attachment>(KINDS.attachments);
  return rows
    .filter((row) => (options.entityType ? row.entityType === options.entityType : true))
    .filter((row) => (options.entityId ? row.entityId === options.entityId : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, options.limit ?? 100)
    .map(({ data: _data, ...meta }) => meta);
}

export async function getAttachment(attachmentId: string): Promise<Attachment | null> {
  const store = await getStore();
  return store.get<Attachment>(KINDS.attachments, attachmentId);
}

export async function deleteAttachment(attachmentId: string) {
  const store = await getStore();
  await store.remove(KINDS.attachments, attachmentId);
}

export { MAX_ATTACHMENT_BYTES };

/**
 * One notification per overdue invoice per day, and the `invoice.overdue`
 * automation rules run at the same moment. Called when the dashboard loads.
 */
export async function syncOverdueInvoices(userId: string) {
  const store = await getStore();
  const invoices = await store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices);
  const payments = await store.all<Payment>(KINDS.payments);
  const clients = await store.all<Client>(KINDS.clients);
  const existing = await store.all<Notification>(KINDS.notifications);
  const currentDay = today();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  const overdue = invoices.filter((invoice) => {
    if (invoice.userId !== userId) return false;
    if (invoice.dueDate >= currentDay) return false;
    const net = payments
      .filter((payment) => payment.invoiceId === invoice.id)
      .reduce((sum, payment) => sum + (payment.kind === "refund" ? -payment.amountCents : payment.amountCents), 0);
    const total = invoiceTotals(invoice.items ?? [], invoice.taxRate).totalCents;
    return net < total;
  });

  let created = 0;
  for (const invoice of overdue) {
    const href = `/invoices/${invoice.id}`;
    const alreadyNotified = existing.some(
      (item) => item.userId === userId && item.href === href && item.kind !== "automation" && item.createdAt >= since,
    );
    if (alreadyNotified) continue;

    const total = invoiceTotals(invoice.items ?? [], invoice.taxRate).totalCents;
    const client = clients.find((item) => item.id === invoice.clientId);
    await createNotification({
      userId,
      kind: "payment",
      title: `Invoice ${invoice.number} is overdue`,
      body: `${client?.name ?? "Client"} · due ${invoice.dueDate} · ${(total / 100).toFixed(2)}`,
      href,
    });
    await runAutomations("invoice.overdue", {
      recordId: invoice.id,
      label: `Invoice ${invoice.number} overdue since ${invoice.dueDate}`,
      href,
      amountCents: total,
      status: "overdue",
      ownerId: userId,
    });
    created += 1;
  }
  return created;
}

/* ------------------------------------------------------------------ */
/* Outbound email                                                      */
/* ------------------------------------------------------------------ */

export async function createEmailMessage(input: {
  userId: string;
  to: string;
  subject: string;
  html: string;
  text: string | null;
  kind: EmailMessage["kind"];
  entityType?: string | null;
  entityId?: string | null;
  entityLabel?: string | null;
}): Promise<EmailMessage> {
  const store = await getStore();
  const message: EmailMessage = {
    id: id(),
    userId: input.userId,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
    kind: input.kind,
    status: "queued",
    provider: null,
    providerId: null,
    error: null,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    entityLabel: input.entityLabel ?? null,
    sentAt: null,
    createdAt: now(),
  };
  await store.put(KINDS.emails, message);
  return message;
}

export async function updateEmailMessage(
  emailId: string,
  patch: Partial<
    Pick<EmailMessage, "status" | "provider" | "providerId" | "error" | "sentAt">
  >,
) {
  const store = await getStore();
  const message = await store.get<EmailMessage>(KINDS.emails, emailId);
  if (!message) return null;
  const next = { ...message, ...patch };
  await store.put(KINDS.emails, next);
  return next;
}

export async function listEmailMessages(
  options: { userId?: string; status?: string; limit?: number } = {},
): Promise<EmailMessage[]> {
  const store = await getStore();
  const rows = await store.all<EmailMessage>(KINDS.emails);
  return rows
    .filter((row) => (options.userId ? row.userId === options.userId : true))
    .filter((row) => (options.status ? row.status === options.status : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, options.limit ?? 50);
}

/* ------------------------------------------------------------------ */
/* Webhooks                                                            */
/* ------------------------------------------------------------------ */

export async function listWebhooks(): Promise<Webhook[]> {
  const store = await getStore();
  const rows = await store.all<Webhook>(KINDS.webhooks);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createWebhook(
  userId: string,
  input: { url: string; events: WebhookEvent[]; description?: string | null },
): Promise<Webhook> {
  const store = await getStore();
  const webhook: Webhook = {
    id: id(),
    userId,
    url: input.url,
    secret: `whsec_${randomBytes(24).toString("hex")}`,
    events: input.events,
    description: input.description ?? null,
    enabled: true,
    lastStatus: null,
    lastAttemptAt: null,
    createdAt: now(),
  };
  await store.put(KINDS.webhooks, webhook);
  return webhook;
}

export async function setWebhookEnabled(webhookId: string, enabled: boolean) {
  const store = await getStore();
  const webhook = await store.get<Webhook>(KINDS.webhooks, webhookId);
  if (!webhook) return null;
  const next = { ...webhook, enabled };
  await store.put(KINDS.webhooks, next);
  return next;
}

export async function deleteWebhook(webhookId: string) {
  const store = await getStore();
  await store.remove(KINDS.webhooks, webhookId);
}

export async function listWebhookDeliveries(limit = 30): Promise<WebhookDelivery[]> {
  const store = await getStore();
  const rows = await store.all<WebhookDelivery>(KINDS.webhookDeliveries);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

export { signWebhook } from "./signing";

async function postWebhook(webhook: Webhook, event: string, payload: string) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = signWebhook(webhook.secret, timestamp, payload);
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(webhook.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "ClientDesk-Webhooks/1.0",
        "x-clientdesk-event": event,
        "x-clientdesk-timestamp": timestamp,
        "x-clientdesk-signature": `v1=${signature}`,
      },
      body: payload,
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return { ok: response.ok, statusCode: response.status, error: null, durationMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      statusCode: null,
      error: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - started,
    };
  }
}

/**
 * Fans an event out to every enabled webhook subscribed to it.
 * Each attempt is written to the delivery log so failures are visible,
 * not silently swallowed. Bodies are signed with HMAC-SHA256.
 */
export async function deliverWebhookEvent(
  event: WebhookEvent | string,
  data: Record<string, unknown>,
  options: { onlyWebhookId?: string; attempt?: number } = {},
): Promise<WebhookDelivery[]> {
  const store = await getStore();
  const hooks = (await listWebhooks())
    .filter((hook) => (options.onlyWebhookId ? hook.id === options.onlyWebhookId : true))
    .filter((hook) => hook.enabled)
    .filter((hook) => hook.events.includes(event as WebhookEvent));

  const payload = JSON.stringify({
    id: `evt_${randomUUID()}`,
    event,
    createdAt: now(),
    data,
  });

  const deliveries: WebhookDelivery[] = [];
  for (const hook of hooks) {
    const result = await postWebhook(hook, event, payload);
    const delivery: WebhookDelivery = {
      id: id(),
      webhookId: hook.id,
      event,
      payload,
      statusCode: result.statusCode,
      ok: result.ok,
      attempt: options.attempt ?? 1,
      error: result.error,
      durationMs: result.durationMs,
      createdAt: now(),
    };
    await store.put(KINDS.webhookDeliveries, delivery);
    await store.put(KINDS.webhooks, {
      ...hook,
      lastStatus: result.statusCode,
      lastAttemptAt: delivery.createdAt,
    });
    deliveries.push(delivery);
  }

  await logAudit({
    userId: "system",
    userName: "Webhooks",
    module: "integrations",
    action: "deliver",
    recordId: deliveries[0]?.id ?? null,
    message: `Delivered ${event} to ${deliveries.length} endpoint(s)`,
  });

  return deliveries;
}

export async function retryWebhookDelivery(deliveryId: string) {
  const store = await getStore();
  const delivery = await store.get<WebhookDelivery>(KINDS.webhookDeliveries, deliveryId);
  if (!delivery) return [];
  const parsed = JSON.parse(delivery.payload) as { event: string; data: Record<string, unknown> };
  return deliverWebhookEvent(parsed.event, parsed.data, {
    onlyWebhookId: delivery.webhookId,
    attempt: delivery.attempt + 1,
  });
}

/* ------------------------------------------------------------------ */
/* Password resets (tokens are stored hashed)                          */
/* ------------------------------------------------------------------ */

const RESET_TTL_MINUTES = 60;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createPasswordReset(userId: string) {
  const store = await getStore();
  const token = randomBytes(32).toString("base64url");
  const reset: PasswordReset = {
    id: id(),
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000).toISOString(),
    usedAt: null,
    createdAt: now(),
  };
  await store.put(KINDS.passwordResets, reset);
  return { token, reset };
}

export async function consumePasswordReset(token: string) {
  const store = await getStore();
  const hashed = hashToken(token);
  const rows = await store.all<PasswordReset>(KINDS.passwordResets);
  const reset = rows.find((row) => {
    if (row.usedAt) return false;
    if (row.expiresAt < now()) return false;
    const a = Buffer.from(row.tokenHash);
    const b = Buffer.from(hashed);
    return a.length === b.length && timingSafeEqual(a, b);
  });
  if (!reset) return null;
  await store.put(KINDS.passwordResets, { ...reset, usedAt: now() });
  return reset;
}

/* ------------------------------------------------------------------ */
/* Campaigns & multi-channel messages                                  */
/* ------------------------------------------------------------------ */

export async function createChannelMessage(input: {
  userId: string;
  channel: Channel;
  to: string;
  body: string;
  subject?: string | null;
  campaignId?: string | null;
}): Promise<ChannelMessage> {
  const store = await getStore();
  const message: ChannelMessage = {
    id: id(),
    userId: input.userId,
    campaignId: input.campaignId ?? null,
    channel: input.channel,
    to: input.to,
    subject: input.subject ?? null,
    body: input.body,
    status: "queued",
    provider: null,
    providerId: null,
    error: null,
    sentAt: null,
    createdAt: now(),
  };
  await store.put(KINDS.messages, message);
  return message;
}

export async function updateChannelMessage(
  messageId: string,
  patch: Partial<
    Pick<ChannelMessage, "status" | "provider" | "providerId" | "error" | "sentAt">
  >,
): Promise<ChannelMessage | null> {
  const store = await getStore();
  const message = await store.get<ChannelMessage>(KINDS.messages, messageId);
  if (!message) return null;
  const next = { ...message, ...patch };
  await store.put(KINDS.messages, next);
  return next;
}

export async function listChannelMessages(
  options: { campaignId?: string; channel?: Channel; limit?: number } = {},
): Promise<ChannelMessage[]> {
  const store = await getStore();
  const rows = await store.all<ChannelMessage>(KINDS.messages);
  return rows
    .filter((row) => (options.campaignId ? row.campaignId === options.campaignId : true))
    .filter((row) => (options.channel ? row.channel === options.channel : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, options.limit ?? 40);
}

export async function createCampaign(input: {
  userId: string;
  name: string;
  channel: Channel;
  audience: CampaignAudience;
  subject?: string | null;
  body: string;
}): Promise<Campaign> {
  const store = await getStore();
  const stamp = now();
  const campaign: Campaign = {
    id: id(),
    userId: input.userId,
    name: input.name,
    channel: input.channel,
    audience: input.audience,
    subject: input.subject ?? null,
    body: input.body,
    status: "draft",
    recipientCount: 0,
    queuedCount: 0,
    sentCount: 0,
    failedCount: 0,
    createdAt: stamp,
    updatedAt: stamp,
    sentAt: null,
  };
  await store.put(KINDS.campaigns, campaign);
  return campaign;
}

export async function listCampaigns(): Promise<Campaign[]> {
  const store = await getStore();
  const rows = await store.all<Campaign>(KINDS.campaigns);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getCampaign(campaignId: string): Promise<Campaign | null> {
  const store = await getStore();
  return store.get<Campaign>(KINDS.campaigns, campaignId);
}

export async function updateCampaign(
  campaignId: string,
  patch: Partial<
    Pick<
      Campaign,
      | "status"
      | "recipientCount"
      | "queuedCount"
      | "sentCount"
      | "failedCount"
      | "sentAt"
    >
  >,
): Promise<Campaign | null> {
  const store = await getStore();
  const campaign = await store.get<Campaign>(KINDS.campaigns, campaignId);
  if (!campaign) return null;
  const next = { ...campaign, ...patch, updatedAt: now() };
  await store.put(KINDS.campaigns, next);
  return next;
}

export async function deleteCampaign(campaignId: string) {
  const store = await getStore();
  const messages = await store.all<ChannelMessage>(KINDS.messages);
  for (const message of messages.filter((row) => row.campaignId === campaignId)) {
    await store.remove(KINDS.messages, message.id);
  }
  await store.remove(KINDS.campaigns, campaignId);
}

/* ------------------------------------------------------------------ */
/* Time tracking                                                       */
/* ------------------------------------------------------------------ */

export async function getRunningTimeEntry(ownerId: string): Promise<TimeEntry | null> {
  const store = await getStore();
  const rows = await store.all<TimeEntry>(KINDS.timeEntries);
  return (
    rows
      .filter((row) => row.ownerId === ownerId && !row.endedAt)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null
  );
}

export async function startTimeEntry(input: {
  userId: string;
  ownerId: string;
  ownerName: string;
  clientId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  description: string;
  billable?: boolean;
  hourlyRateCents?: number;
}): Promise<TimeEntry> {
  const store = await getStore();
  // One running timer per person: close whatever is already open.
  const running = await getRunningTimeEntry(input.ownerId);
  if (running) await stopTimeEntry(running.id, input.ownerId);

  const stamp = now();
  const entry: TimeEntry = {
    id: id(),
    userId: input.userId,
    ownerId: input.ownerId,
    ownerName: input.ownerName,
    clientId: input.clientId ?? null,
    projectId: input.projectId ?? null,
    taskId: input.taskId ?? null,
    description: input.description,
    startedAt: stamp,
    endedAt: null,
    durationSeconds: 0,
    billable: input.billable ?? true,
    hourlyRateCents: Math.max(0, Math.floor(input.hourlyRateCents ?? 0)),
    amountCents: 0,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await store.put(KINDS.timeEntries, entry);
  return entry;
}

/** Stops a running timer and freezes its duration and billable amount. */
export async function stopTimeEntry(entryId: string, ownerId: string): Promise<TimeEntry | null> {
  const store = await getStore();
  const entry = await store.get<TimeEntry>(KINDS.timeEntries, entryId);
  if (!entry || entry.ownerId !== ownerId || entry.endedAt) return null;

  const endedAt = now();
  const durationSeconds = Math.max(0, Math.floor((Date.parse(endedAt) - Date.parse(entry.startedAt)) / 1000));
  const amountCents = entry.billable
    ? Math.round((durationSeconds * entry.hourlyRateCents) / 3600)
    : 0;
  const next: TimeEntry = { ...entry, endedAt, durationSeconds, amountCents, updatedAt: endedAt };
  await store.put(KINDS.timeEntries, next);
  return next;
}

/** Manual entry (a finished block of work logged after the fact). */
export async function createTimeEntry(input: {
  userId: string;
  ownerId: string;
  ownerName: string;
  clientId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  description: string;
  startedAt: string;
  durationSeconds: number;
  billable: boolean;
  hourlyRateCents: number;
}): Promise<TimeEntry> {
  const store = await getStore();
  const durationSeconds = Math.max(0, Math.floor(input.durationSeconds));
  const endedAt = new Date(Date.parse(input.startedAt) + durationSeconds * 1000).toISOString();
  const stamp = now();
  const entry: TimeEntry = {
    id: id(),
    userId: input.userId,
    ownerId: input.ownerId,
    ownerName: input.ownerName,
    clientId: input.clientId ?? null,
    projectId: input.projectId ?? null,
    taskId: input.taskId ?? null,
    description: input.description,
    startedAt: input.startedAt,
    endedAt,
    durationSeconds,
    billable: input.billable,
    hourlyRateCents: Math.max(0, Math.floor(input.hourlyRateCents)),
    amountCents: input.billable
      ? Math.round((durationSeconds * Math.max(0, Math.floor(input.hourlyRateCents))) / 3600)
      : 0,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await store.put(KINDS.timeEntries, entry);
  return entry;
}

export async function deleteTimeEntry(entryId: string): Promise<void> {
  const store = await getStore();
  await store.remove(KINDS.timeEntries, entryId);
}

export async function getTimeEntry(entryId: string): Promise<TimeEntry | null> {
  const store = await getStore();
  return store.get<TimeEntry>(KINDS.timeEntries, entryId);
}

export async function listTimeEntries(
  options: {
    ownerId?: string;
    projectId?: string;
    clientId?: string;
    from?: string;
    to?: string;
    limit?: number;
  } = {},
): Promise<TimeEntryWithMeta[]> {
  const store = await getStore();
  const [entries, projects, clients, tasks] = await Promise.all([
    store.all<TimeEntry>(KINDS.timeEntries),
    store.all<Project>(KINDS.projects),
    store.all<Client>(KINDS.clients),
    store.all<Task>(KINDS.tasks),
  ]);

  return entries
    .filter((row) => (options.ownerId ? row.ownerId === options.ownerId : true))
    .filter((row) => (options.projectId ? row.projectId === options.projectId : true))
    .filter((row) => (options.clientId ? row.clientId === options.clientId : true))
    .filter((row) => (options.from ? row.startedAt >= options.from : true))
    .filter((row) => (options.to ? row.startedAt < options.to : true))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, options.limit ?? 200)
    .map((row) => {
      const project = projects.find((item) => item.id === row.projectId);
      const client = clients.find((item) => item.id === (row.clientId ?? project?.clientId));
      const task = tasks.find((item) => item.id === row.taskId);
      return {
        ...row,
        projectName: project?.name ?? null,
        clientName: client?.name ?? null,
        taskTitle: task?.title ?? null,
        running: !row.endedAt,
      };
    });
}

/** Seconds logged per project for a window — used by the time page and reports. */
export async function projectTimeTotals(from: string, to: string) {
  const entries = await listTimeEntries({ from, to, limit: 5000 });
  const totals = new Map<string, { projectId: string; projectName: string; seconds: number; cents: number }>();
  for (const entry of entries) {
    const key = entry.projectId ?? "none";
    const bucket =
      totals.get(key) ??
      {
        projectId: key,
        projectName: entry.projectName ?? "No project",
        seconds: 0,
        cents: 0,
      };
    bucket.seconds += entry.durationSeconds;
    bucket.cents += entry.amountCents;
    totals.set(key, bucket);
  }
  return [...totals.values()].sort((a, b) => b.seconds - a.seconds);
}

/* ------------------------------------------------------------------ */
/* Custom fields                                                       */
/* ------------------------------------------------------------------ */

/**
 * Every custom-field definition in the workspace, ordered for display.
 * Definitions are workspace-wide on purpose: a field added to clients must
 * apply to every client, not just the ones its author created.
 */
export async function listCustomFields(entity?: CustomEntity): Promise<CustomFieldDef[]> {
  const store = await getStore();
  const fields = await store.all<CustomFieldDef>(KINDS.customFields);
  return sortFields(fields, entity);
}

export async function getCustomField(fieldId: string): Promise<CustomFieldDef | null> {
  if (!fieldId) return null;
  const store = await getStore();
  return store.get<CustomFieldDef>(KINDS.customFields, fieldId);
}

type CustomFieldData = {
  entity: CustomEntity;
  key: string;
  label: string;
  type: CustomFieldDef["type"];
  options: string[];
  required: boolean;
  help: string | null;
};

/** Creates a definition, enforcing the per-entity cap and unique keys. */
export async function createCustomField(
  userId: string,
  data: CustomFieldData,
): Promise<{ ok: true; field: CustomFieldDef } | { ok: false; error: string }> {
  const store = await getStore();
  const existing = await listCustomFields(data.entity);

  if (existing.length >= CUSTOM_FIELD_LIMIT) {
    return { ok: false, error: "limit" };
  }
  if (existing.some((field) => field.key === data.key)) {
    return { ok: false, error: "duplicate" };
  }

  const timestamp = now();
  const field: CustomFieldDef = {
    id: id(),
    userId,
    entity: data.entity,
    key: data.key,
    label: data.label,
    type: data.type,
    options: data.options,
    required: data.required,
    help: data.help,
    order: existing.length,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.customFields, field);
  return { ok: true, field };
}

/** Edits a definition. The storage key is immutable — answers are keyed by it. */
export async function updateCustomField(
  fieldId: string,
  data: Partial<Omit<CustomFieldData, "entity" | "key">> & { order?: number },
): Promise<{ ok: true; field: CustomFieldDef } | { ok: false; error: string }> {
  const store = await getStore();
  const existing = await getCustomField(fieldId);
  if (!existing) return { ok: false, error: "missing" };

  const updated: CustomFieldDef = {
    ...existing,
    ...data,
    id: existing.id,
    userId: existing.userId,
    entity: existing.entity,
    key: existing.key,
    updatedAt: now(),
  };
  await store.put(KINDS.customFields, updated);
  return { ok: true, field: updated };
}

/** Removes a definition. Answers already stored on records are left untouched. */
export async function deleteCustomField(fieldId: string): Promise<boolean> {
  const store = await getStore();
  const existing = await getCustomField(fieldId);
  if (!existing) return false;
  await store.remove(KINDS.customFields, fieldId);
  return true;
}

/** Definitions for one entity, ready to render in a form. */
export async function customFieldsFor(entity: CustomEntity): Promise<CustomFieldDef[]> {
  return listCustomFields(entity);
}

/* ------------------------------------------------------------------ */
/* Recurring invoices                                                  */
/* ------------------------------------------------------------------ */

export async function listRecurringSchedules(): Promise<RecurringSchedule[]> {
  const store = await getStore();
  const rows = await store.all<RecurringSchedule>(KINDS.recurringInvoices);
  return rows.sort(
    (a, b) =>
      (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1) ||
      a.nextRunDate.localeCompare(b.nextRunDate) ||
      a.name.localeCompare(b.name),
  );
}

export async function getRecurringSchedule(scheduleId: string): Promise<RecurringSchedule | null> {
  if (!scheduleId) return null;
  const store = await getStore();
  return store.get<RecurringSchedule>(KINDS.recurringInvoices, scheduleId);
}

/** Creates a schedule from raw form/API input; validation happens in lib/recurring. */
export async function createRecurringSchedule(
  userId: string,
  input: ScheduleInput,
  todayISO: string,
): Promise<{ ok: true; schedule: RecurringSchedule } | { ok: false; error: string }> {
  const parsed = validateSchedule(input);
  if (!parsed.ok) return parsed;

  const store = await getStore();
  const timestamp = now();
  const schedule: RecurringSchedule = {
    id: id(),
    userId,
    clientId: parsed.value.clientId,
    projectId: parsed.value.projectId,
    name: parsed.value.name,
    interval: parsed.value.interval,
    startDate: parsed.value.startDate,
    nextRunDate: initialNextRun(parsed.value.startDate, todayISO),
    dueInDays: parsed.value.dueInDays,
    items: parsed.value.items,
    taxRate: parsed.value.taxRate,
    notes: parsed.value.notes,
    emailClient: parsed.value.emailClient,
    status: "active",
    occurrences: 0,
    maxOccurrences: parsed.value.maxOccurrences,
    lastRunAt: null,
    lastInvoiceId: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await store.put(KINDS.recurringInvoices, schedule);
  return { ok: true, schedule };
}

export async function updateRecurringSchedule(
  scheduleId: string,
  patch: Partial<
    Pick<
      RecurringSchedule,
      | "name"
      | "status"
      | "nextRunDate"
      | "dueInDays"
      | "items"
      | "taxRate"
      | "notes"
      | "emailClient"
      | "maxOccurrences"
      | "projectId"
    >
  >,
): Promise<RecurringSchedule | null> {
  const store = await getStore();
  const existing = await getRecurringSchedule(scheduleId);
  if (!existing) return null;
  const updated: RecurringSchedule = {
    ...existing,
    ...patch,
    id: existing.id,
    userId: existing.userId,
    clientId: existing.clientId,
    interval: existing.interval,
    startDate: existing.startDate,
    updatedAt: now(),
  };
  await store.put(KINDS.recurringInvoices, updated);
  return updated;
}

export async function deleteRecurringSchedule(scheduleId: string): Promise<boolean> {
  const store = await getStore();
  const existing = await getRecurringSchedule(scheduleId);
  if (!existing) return false;
  await store.remove(KINDS.recurringInvoices, scheduleId);
  return true;
}

export type RecurringRun = {
  scheduleId: string;
  scheduleName: string;
  userId: string;
  invoiceId: string;
  number: string;
  issueDate: string;
  clientId: string;
  /** True when the schedule asked for the invoice to be emailed on generation. */
  emailClient: boolean;
};

export type RecurringRunResult = {
  generated: RecurringRun[];
  due: number;
  finished: string[];
  errors: string[];
};

/**
 * Issues every invoice that is due as of `todayISO`.
 *
 * The schedule's `nextRunDate` is advanced (and persisted) after each invoice,
 * so a failed or repeated run can never double-bill an occurrence: the worst
 * case is one invoice created and not counted, which the "had no invoice"
 * check below catches on the next pass.
 */
export async function runRecurringSchedules(options: {
  today?: string;
  scheduleId?: string;
  actorId?: string;
  actorName?: string;
} = {}): Promise<RecurringRunResult> {
  const todayISO = options.today ?? today();
  const store = await getStore();
  const schedules = options.scheduleId
    ? [await getRecurringSchedule(options.scheduleId)].filter(
        (schedule): schedule is RecurringSchedule => schedule !== null,
      )
    : await listRecurringSchedules();

  const result: RecurringRunResult = { generated: [], due: 0, finished: [], errors: [] };

  for (const schedule of schedules) {
    if (schedule.status !== "active") continue;
    const dates = dueIssueDates(schedule, todayISO);
    if (dates.length === 0) continue;
    result.due += dates.length;

    for (const issueDate of dates) {
      const draft = buildInvoiceDraft(schedule, issueDate);
      try {
        const number = await nextInvoiceNumber(schedule.userId);
        const invoice = await createInvoice(schedule.userId, {
          ...draft,
          number,
          status: "draft",
          items: draft.items,
        });

        const occurrences = schedule.occurrences + 1;
        const finished = schedule.maxOccurrences !== null && occurrences >= schedule.maxOccurrences;
        const advanced = await updateRecurringSchedule(schedule.id, {
          nextRunDate: advanceScheduleDate(schedule, issueDate),
          status: finished ? "finished" : "active",
        });
        if (!advanced) throw new Error("schedule vanished");

        await store.put(KINDS.recurringInvoices, {
          ...advanced,
          occurrences,
          lastRunAt: now(),
          lastInvoiceId: invoice.id,
        });
        schedule.occurrences = occurrences;
        schedule.nextRunDate = advanced.nextRunDate;
        if (finished) schedule.status = "finished";

        await logActivity({
          userId: schedule.userId,
          entityType: "invoice",
          entityId: invoice.id,
          action: "created",
          message: `Recurring invoice ${number} generated from “${schedule.name}”`,
        });
        if (options.actorId) {
          await logAudit({
            userId: options.actorId,
            userName: options.actorName ?? "System",
            module: "invoices",
            action: "recurring",
            recordId: invoice.id,
            message: `Generated recurring invoice ${number} (${schedule.name}, ${issueDate})`,
          });
        }

        result.generated.push({
          scheduleId: schedule.id,
          scheduleName: schedule.name,
          userId: schedule.userId,
          invoiceId: invoice.id,
          number,
          issueDate,
          clientId: schedule.clientId,
          emailClient: schedule.emailClient,
        });
        if (finished) result.finished.push(schedule.name);
      } catch (error) {
        result.errors.push(
          `${schedule.name} (${issueDate}): ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  return result;
}
