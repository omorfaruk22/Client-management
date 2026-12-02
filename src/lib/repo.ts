import { randomUUID } from "node:crypto";
import { getStore, KINDS } from "./store";
import type {
  Activity,
  AuditLog,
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
  InvoiceWithMeta,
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

type UserDoc = User & { passwordHash: string };

const safeUser = (doc: UserDoc): User => {
  const { passwordHash, ...rest } = doc;
  return {
    ...rest,
    roleId: rest.roleId ?? null,
    department: rest.department ?? null,
    status: rest.status === "inactive" ? "inactive" : "active",
    lastLoginAt: rest.lastLoginAt ?? null,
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

export function invoiceTotals(items: InvoiceItem[], taxRate: number) {
  const subtotalCents = items.reduce(
    (sum, item) => sum + Math.round(item.quantity * item.unitPriceCents),
    0,
  );
  const taxCents = Math.round((subtotalCents * (taxRate ?? 0)) / 100);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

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
    items,
  };
}

export async function listInvoices(
  userId: string,
  opts: { status?: string; clientId?: string; projectId?: string; search?: string } = {},
): Promise<InvoiceWithMeta[]> {
  const store = await getStore();
  const [invoices, clients, projects] = await Promise.all([
    store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices),
    store.all<Client>(KINDS.clients),
    store.all<Project>(KINDS.projects),
  ]);
  const search = (opts.search ?? "").trim().toLowerCase();

  return invoices
    .map((invoice) => {
      const client = clients.find((c) => c.id === invoice.clientId);
      const project = projects.find((p) => p.id === invoice.projectId);
      return {
        ...withTotals(invoice),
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
  return {
    ...withTotals(invoice),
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
  const [clients, projects, tasks, invoiceDocs, activity] = await Promise.all([
    store.all<Client>(KINDS.clients),
    store.all<Project>(KINDS.projects),
    store.all<Task>(KINDS.tasks),
    store.all<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices),
    listActivity(userId, 8),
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
    paidCents: invoices
      .filter((i) => i.status === "paid")
      .reduce((sum, i) => sum + i.totalCents, 0),
    outstandingCents: invoices
      .filter((i) => ["sent", "overdue"].includes(i.status))
      .reduce((sum, i) => sum + i.totalCents, 0),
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
