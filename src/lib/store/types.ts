/**
 * Tiny document-store abstraction.
 *
 * Two backends implement it:
 *  - MongoDB (used whenever MONGODB_URI is set and reachable, e.g. on Vercel)
 *  - SQLite file (local development / preview sandbox)
 *
 * Business logic lives in src/lib/repo.ts and is shared by both backends,
 * so the app behaves identically no matter where it is deployed.
 */

export type Doc = Record<string, any> & { id: string };

export const KINDS = {
  users: "users",
  clients: "clients",
  projects: "projects",
  tasks: "tasks",
  invoices: "invoices",
  notes: "notes",
  activity: "activity",
  roles: "roles",
  leads: "leads",
  deals: "deals",
  auditLogs: "auditLogs",
  products: "products",
  payments: "payments",
  expenses: "expenses",
  quotations: "quotations",
  contacts: "contacts",
  tickets: "tickets",
  interactions: "interactions",
  kbArticles: "kbArticles",
  notifications: "notifications",
  automationRules: "automationRules",
  automationRuns: "automationRuns",
  attachments: "attachments",
  emails: "emails",
  webhooks: "webhooks",
  webhookDeliveries: "webhookDeliveries",
  passwordResets: "passwordResets",
  refreshTokens: "refreshTokens",
  campaigns: "campaigns",
  timeEntries: "timeEntries",
  customFields: "customFields",
  recurringInvoices: "recurringInvoices",
  messages: "messages",
} as const;

export type Kind = (typeof KINDS)[keyof typeof KINDS];

export interface DocStore {
  readonly driver: "mongodb" | "sqlite";
  all<T extends Doc>(kind: Kind): Promise<T[]>;
  list<T extends Doc>(kind: Kind, userId: string): Promise<T[]>;
  get<T extends Doc>(kind: Kind, id: string): Promise<T | null>;
  put(kind: Kind, doc: Doc): Promise<void>;
  remove(kind: Kind, id: string): Promise<void>;
  nextSeq(name: string): Promise<number>;
}
