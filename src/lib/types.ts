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
  /** True when a TOTP authenticator is required at sign-in. */
  twoFactorEnabled: boolean;
  createdAt: string;
};

export type UserWithRole = User & {
  roleName: string;
  roleKey: string;
  permissions: string[];
};

/** Tenant-defined answers, keyed by CustomFieldDef.key. Always strings. */
export type CustomValues = Record<string, string>;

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
  /** Answers to workspace-defined custom fields. */
  custom?: CustomValues;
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
  /** Answers to workspace-defined custom fields. */
  custom?: CustomValues;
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
  /** Answers to workspace-defined custom fields. */
  custom?: CustomValues;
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
  paidCents: number;
  balanceCents: number;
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

/* ------------------------------------------------------------------ */
/* Billing, finance, delivery and support                              */
/* ------------------------------------------------------------------ */

export type Product = {
  id: string;
  userId: string;
  name: string;
  sku: string | null;
  description: string | null;
  unit: string;
  unitPriceCents: number;
  taxRate: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PaymentKind = "payment" | "refund";

export type Payment = {
  id: string;
  userId: string;
  invoiceId: string;
  clientId: string | null;
  amountCents: number;
  kind: PaymentKind;
  method: string;
  reference: string | null;
  paidAt: string;
  notes: string | null;
  createdAt: string;
};

export type PaymentWithMeta = Payment & {
  invoiceNumber: string;
  clientName: string;
};

export type ExpenseStatus = "pending" | "approved" | "rejected";

export type Expense = {
  id: string;
  userId: string;
  category: string;
  vendor: string | null;
  description: string;
  amountCents: number;
  spentAt: string;
  status: ExpenseStatus;
  requestedBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type QuotationStatus =
  | "draft"
  | "sent"
  | "accepted"
  | "declined"
  | "expired";

export type QuotationItem = {
  description: string;
  quantity: number;
  unitPriceCents: number;
};

export type Quotation = {
  id: string;
  userId: string;
  clientId: string;
  number: string;
  title: string;
  status: QuotationStatus;
  issueDate: string;
  validUntil: string | null;
  taxRate: number;
  notes: string | null;
  items: QuotationItem[];
  convertedInvoiceId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type QuotationWithMeta = Quotation & {
  clientName: string;
  clientCompany: string | null;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
};

export type Contact = {
  id: string;
  userId: string;
  clientId: string;
  name: string;
  title: string | null;
  email: string | null;
  phone: string | null;
  isPrimary: boolean;
  notes: string | null;
  createdAt: string;
};

export type TicketStatus =
  | "open"
  | "in_progress"
  | "waiting"
  | "resolved"
  | "closed";

export type Ticket = {
  id: string;
  userId: string;
  clientId: string;
  subject: string;
  description: string | null;
  priority: Priority;
  status: TicketStatus;
  channel: string;
  assigneeId: string | null;
  slaDueAt: string | null;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TicketWithMeta = Ticket & {
  clientName: string;
  assigneeName: string | null;
  slaBreached: boolean;
};

/* ------------------------------------------------------------------ */
/* Communications and knowledge base                                   */
/* ------------------------------------------------------------------ */

export type InteractionType = "call" | "email" | "meeting" | "whatsapp" | "note";

export type Interaction = {
  id: string;
  userId: string;
  clientId: string;
  projectId: string | null;
  type: InteractionType;
  subject: string;
  body: string | null;
  occurredAt: string;
  durationMinutes: number | null;
  ownerId: string;
  ownerName: string | null;
  createdAt: string;
};

export type InteractionWithMeta = Interaction & {
  clientName: string;
};

export type KbArticle = {
  id: string;
  userId: string;
  title: string;
  slug: string;
  category: string;
  body: string;
  published: boolean;
  views: number;
  createdAt: string;
  updatedAt: string;
};

/* ------------------------------------------------------------------ */
/* Notifications, automation and documents                             */
/* ------------------------------------------------------------------ */

export type NotificationKind = "system" | "automation" | "sla" | "payment" | "task";

export type Notification = {
  id: string;
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export const AUTOMATION_TRIGGERS = [
  "invoice.created",
  "invoice.overdue",
  "ticket.created",
  "lead.created",
  "quotation.accepted",
] as const;

export type AutomationTrigger = (typeof AUTOMATION_TRIGGERS)[number];

export type AutomationAction = "notify" | "set_priority" | "assign";

export type AutomationRule = {
  id: string;
  userId: string;
  name: string;
  trigger: AutomationTrigger;
  conditionField: "amount" | "priority" | "status" | "none";
  conditionOperator: "gte" | "lte" | "eq" | "none";
  conditionValue: string | null;
  actionType: AutomationAction;
  actionValue: string | null;
  enabled: boolean;
  runCount: number;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AutomationRun = {
  id: string;
  userId: string;
  ruleId: string;
  ruleName: string;
  trigger: string;
  recordLabel: string;
  result: string;
  createdAt: string;
};

export type AttachmentEntity = "client" | "invoice" | "expense" | "ticket";

export type Attachment = {
  id: string;
  userId: string;
  entityType: AttachmentEntity;
  entityId: string;
  entityLabel: string;
  name: string;
  mimeType: string;
  size: number;
  /** base64 payload for the database driver; empty when stored on Cloudinary */
  data: string;
  /** where the bytes actually live */
  storage: "database" | "cloudinary";
  /** remote URL for the Cloudinary driver */
  url: string | null;
  /** Cloudinary public_id, used for remote deletes */
  publicId: string | null;
  uploadedBy: string;
  createdAt: string;
};

export type AttachmentMeta = Omit<Attachment, "data">;

/* ------------------------------------------------------------------ */
/* Outbound email, webhooks and password resets                        */
/* ------------------------------------------------------------------ */

export type EmailStatus = "queued" | "sent" | "failed";

export type EmailMessage = {
  id: string;
  userId: string;
  to: string;
  subject: string;
  html: string;
  text: string | null;
  kind: "invoice" | "quotation" | "receipt" | "password-reset" | "test" | "reminder";
  status: EmailStatus;
  provider: string | null;
  /** Provider-side id: Resend's message id or the SMTP Message-ID. */
  providerId: string | null;
  error: string | null;
  entityType: string | null;
  entityId: string | null;
  entityLabel: string | null;
  sentAt: string | null;
  createdAt: string;
};

export type WebhookEvent =
  | "invoice.created"
  | "invoice.paid"
  | "payment.received"
  | "quotation.accepted"
  | "ticket.created"
  | "client.created";

export const WEBHOOK_EVENTS: WebhookEvent[] = [
  "invoice.created",
  "invoice.paid",
  "payment.received",
  "quotation.accepted",
  "ticket.created",
  "client.created",
];

export type Webhook = {
  id: string;
  userId: string;
  url: string;
  secret: string;
  events: WebhookEvent[];
  description: string | null;
  enabled: boolean;
  lastStatus: number | null;
  lastAttemptAt: string | null;
  createdAt: string;
};

export type WebhookDelivery = {
  id: string;
  webhookId: string;
  event: string;
  payload: string;
  statusCode: number | null;
  ok: boolean;
  attempt: number;
  error: string | null;
  durationMs: number;
  createdAt: string;
};

export type PasswordReset = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
};

/* ------------------------------------------------------------------ */
/* Campaigns & multi-channel messages                                  */
/* ------------------------------------------------------------------ */

export type Channel = "email" | "sms" | "whatsapp";

export type ChannelMessageStatus = "queued" | "sent" | "failed";

export type ChannelMessage = {
  id: string;
  userId: string;
  campaignId: string | null;
  channel: Channel;
  to: string;
  subject: string | null;
  body: string;
  status: ChannelMessageStatus;
  provider: string | null;
  providerId: string | null;
  error: string | null;
  sentAt: string | null;
  createdAt: string;
};

export type CampaignStatus = "draft" | "sending" | "sent" | "failed";

export type CampaignAudience = "clients" | "active-clients" | "leads";

export type Campaign = {
  id: string;
  userId: string;
  name: string;
  channel: Channel;
  audience: CampaignAudience;
  subject: string | null;
  body: string;
  status: CampaignStatus;
  recipientCount: number;
  queuedCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
};

/* ------------------------------------------------------------------ */
/* Time tracking                                                       */
/* ------------------------------------------------------------------ */

export type TimeEntry = {
  id: string;
  userId: string;
  /** the person who did the work (usually the same as userId) */
  ownerId: string;
  ownerName: string;
  clientId: string | null;
  projectId: string | null;
  taskId: string | null;
  description: string;
  /** UTC timestamps; endedAt is null while the timer is running */
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  billable: boolean;
  hourlyRateCents: number;
  amountCents: number;
  createdAt: string;
  updatedAt: string;
};

export type TimeEntryWithMeta = TimeEntry & {
  projectName: string | null;
  clientName: string | null;
  taskTitle: string | null;
  running: boolean;
};
