export type Role = {
  id: string;
  key: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
};

export type User = {
  id: string;
  name: string;
  email: string;
  company: string | null;
  currency: string;
  roleId: string | null;
  department: string | null;
  status: "active" | "inactive";
  lastLoginAt: string | null;
  createdAt: string;
};

export type UserWithRole = User & {
  roleName: string;
  roleKey: string;
  permissions: string[];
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

/* ------------------------------------------------------------------ */
/* CRM: leads & deals                                                  */
/* ------------------------------------------------------------------ */

export type LeadStatus =
  | "new"
  | "contacted"
  | "qualified"
  | "proposal"
  | "negotiation"
  | "converted"
  | "lost";

export type Priority = "low" | "medium" | "high";

export type Lead = {
  id: string;
  userId: string;
  ownerId: string | null;
  ownerName: string | null;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  industry: string | null;
  source: string;
  service: string | null;
  valueCents: number;
  priority: Priority;
  status: LeadStatus;
  followUpDate: string | null;
  notes: string | null;
  lostReason: string | null;
  convertedClientId: string | null;
  convertedDealId: string | null;
  convertedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DealStage =
  | "prospecting"
  | "qualification"
  | "needs_analysis"
  | "proposal"
  | "negotiation"
  | "won"
  | "lost";

export type Deal = {
  id: string;
  userId: string;
  clientId: string | null;
  leadId: string | null;
  ownerId: string | null;
  ownerName: string | null;
  name: string;
  valueCents: number;
  probability: number;
  stage: DealStage;
  expectedCloseDate: string | null;
  source: string | null;
  competitor: string | null;
  notes: string | null;
  lostReason: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DealWithMeta = Deal & {
  clientName: string;
  clientCompany: string | null;
};

export type AuditLog = {
  id: string;
  userId: string;
  userName: string;
  module: string;
  action: string;
  recordId: string | null;
  message: string;
  createdAt: string;
};
