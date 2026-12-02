export type User = {
  id: string;
  name: string;
  email: string;
  company: string | null;
  currency: string;
  createdAt: string;
};

export type ClientStatus = "lead" | "active" | "inactive" | "archived";

export type Client = {
  id: string;
  userId: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  status: ClientStatus;
  tags: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ClientWithStats = Client & {
  projectCount: number;
  openTaskCount: number;
  invoicedCents: number;
  outstandingCents: number;
};

export type ProjectStatus =
  | "planning"
  | "in_progress"
  | "review"
  | "completed"
  | "on_hold";

export type Project = {
  id: string;
  userId: string;
  clientId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  budgetCents: number;
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProjectWithMeta = Project & {
  clientName: string;
  taskCount: number;
  doneTaskCount: number;
  invoicedCents: number;
};

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";

export type Task = {
  id: string;
  userId: string;
  clientId: string | null;
  projectId: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TaskWithMeta = Task & {
  clientName: string | null;
  projectName: string | null;
};

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue" | "void";

export type Invoice = {
  id: string;
  userId: string;
  clientId: string;
  projectId: string | null;
  number: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  taxRate: number;
  notes: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InvoiceItem = {
  id: string;
  invoiceId: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  sortOrder: number;
};

export type InvoiceWithMeta = Invoice & {
  clientName: string;
  clientCompany: string | null;
  projectName: string | null;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  items?: InvoiceItem[];
};

export type Note = {
  id: string;
  userId: string;
  clientId: string | null;
  body: string;
  createdAt: string;
};

export type Activity = {
  id: string;
  userId: string;
  entityType: string;
  entityId: string | null;
  action: string;
  message: string;
  createdAt: string;
};

export type DashboardStats = {
  totalClients: number;
  activeClients: number;
  activeProjects: number;
  openTasks: number;
  overdueTasks: number;
  paidCents: number;
  outstandingCents: number;
  draftCount: number;
};
