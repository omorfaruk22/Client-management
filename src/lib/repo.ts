import { randomUUID } from "node:crypto";
import { getStore, KINDS } from "./store";
import type {
  Activity,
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

export async function getUserById(userId: string): Promise<User | null> {
  const store = await getStore();
  const user = await store.get<UserDoc>(KINDS.users, userId);
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

export async function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  company?: string | null;
}): Promise<User> {
  const store = await getStore();
  const doc: UserDoc = {
    id: id(),
    name: input.name,
    email: input.email.trim().toLowerCase(),
    passwordHash: input.passwordHash,
    company: input.company ?? null,
    currency: "BDT",
    createdAt: now(),
  };
  await store.put(KINDS.users, doc);
  const { passwordHash, ...safe } = doc;
  return safe;
}

export async function updateUser(
  userId: string,
  patch: Partial<Pick<User, "name" | "email" | "company" | "currency">>,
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
  const items = await store.list<Activity>(KINDS.activity, userId);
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
    store.list<Client>(KINDS.clients, userId),
    store.list<Project>(KINDS.projects, userId),
    store.list<Task>(KINDS.tasks, userId),
    store.list<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices, userId),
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
  if (!client || client.userId !== userId) return null;
  return client;
}

export async function clientOptions(userId: string) {
  const store = await getStore();
  const clients = await store.list<Client>(KINDS.clients, userId);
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
    store.list<Project>(KINDS.projects, userId),
    store.list<Task>(KINDS.tasks, userId),
    store.list<Invoice>(KINDS.invoices, userId),
    store.list<Note>(KINDS.notes, userId),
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
    store.list<Project>(KINDS.projects, userId),
    store.list<Client>(KINDS.clients, userId),
    store.list<Task>(KINDS.tasks, userId),
    store.list<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices, userId),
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
  if (!project || project.userId !== userId) return null;
  const [client, tasks, invoiceDocs] = await Promise.all([
    store.get<Client>(KINDS.clients, project.clientId),
    store.list<Task>(KINDS.tasks, userId),
    store.list<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices, userId),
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
    store.list<Task>(KINDS.tasks, userId),
    store.list<Invoice>(KINDS.invoices, userId),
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
    store.list<Task>(KINDS.tasks, userId),
    store.list<Client>(KINDS.clients, userId),
    store.list<Project>(KINDS.projects, userId),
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
  if (!task || task.userId !== userId) return null;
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
    store.list<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices, userId),
    store.list<Client>(KINDS.clients, userId),
    store.list<Project>(KINDS.projects, userId),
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
  if (!invoice || invoice.userId !== userId) return null;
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
  const invoices = await store.list<Invoice>(KINDS.invoices, userId);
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
  if (!existing || existing.userId !== userId) return null;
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
  if (!existing || existing.userId !== userId) return null;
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
  if (!invoice || invoice.userId !== userId) return;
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
  const notes = await store.list<Note>(KINDS.notes, userId);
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
  if (!note || note.userId !== userId) return;
  await store.remove(KINDS.notes, noteId);
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export async function getDashboard(userId: string) {
  const store = await getStore();
  const [clients, projects, tasks, invoiceDocs, activity] = await Promise.all([
    store.list<Client>(KINDS.clients, userId),
    store.list<Project>(KINDS.projects, userId),
    store.list<Task>(KINDS.tasks, userId),
    store.list<Invoice & { items?: InvoiceItem[] }>(KINDS.invoices, userId),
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
