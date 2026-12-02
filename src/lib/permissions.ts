/**
 * Permission catalogue + built-in roles.
 *
 * Permissions are strings shaped `<module>.<action>` – for example
 * `clients.read` or `invoices.write`. The wildcard `*` grants everything and
 * `<module>.*` grants every action inside one module.
 */

export const MODULES = [
  { key: "clients", label: "Clients" },
  { key: "leads", label: "Leads" },
  { key: "deals", label: "Deals" },
  { key: "quotations", label: "Quotations" },
  { key: "projects", label: "Projects" },
  { key: "time", label: "Time tracking" },
  { key: "tasks", label: "Tasks" },
  { key: "invoices", label: "Invoices" },
  { key: "payments", label: "Payments" },
  { key: "expenses", label: "Expenses" },
  { key: "support", label: "Support" },
  { key: "products", label: "Products" },
  { key: "communications", label: "Communications" },
  { key: "campaigns", label: "Campaigns" },
  { key: "kb", label: "Knowledge base" },
  { key: "documents", label: "Documents" },
  { key: "automation", label: "Automation" },
  { key: "integrations", label: "Integrations & email" },
  { key: "reports", label: "Reports" },
  { key: "users", label: "Users & teams" },
  { key: "roles", label: "Roles" },
  { key: "audit", label: "Audit log" },
  { key: "settings", label: "Settings" },
  { key: "custom", label: "Custom fields" },
] as const;

export const ACTIONS = [
  { key: "read", label: "View" },
  { key: "write", label: "Create & edit" },
  { key: "manage", label: "Manage / delete" },
] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];

export function permissionList(): string[] {
  return MODULES.flatMap((module) =>
    ACTIONS.map((action) => `${module.key}.${action.key}`),
  );
}

export function can(permissions: string[] | undefined, required: string) {
  if (!permissions?.length) return false;
  if (permissions.includes("*")) return true;
  if (permissions.includes(required)) return true;
  const [module] = required.split(".");
  return permissions.includes(`${module}.*`);
}

const ALL = ["*"];

const modulesWith = (
  modules: ModuleKey[],
  actions: Array<"read" | "write" | "manage"> = ["read", "write", "manage"],
) => modules.flatMap((module) => actions.map((action) => `${module}.${action}`));

export type SystemRole = {
  key: string;
  name: string;
  description: string;
  permissions: string[];
};

export const SYSTEM_ROLES: SystemRole[] = [
  {
    key: "super_admin",
    name: "Super Admin",
    description: "Unrestricted access to every module, user and setting.",
    permissions: ALL,
  },
  {
    key: "admin",
    name: "Admin",
    description: "Full operational access. Cannot edit the Super Admin role.",
    permissions: modulesWith(
      [
        "clients",
        "leads",
        "deals",
        "quotations",
        "projects",
        "time",
        "tasks",
        "invoices",
        "payments",
        "expenses",
        "support",
        "products",
        "communications",
        "campaigns",
        "kb",
        "documents",
        "automation",
        "integrations",
        "reports",
        "users",
        "settings",
        "custom",
      ],
      ["read", "write", "manage"],
    ).concat(["audit.read", "roles.read"]),
  },
  {
    key: "sales_manager",
    name: "Sales Manager",
    description: "Owns the pipeline: leads, deals, clients and sales reports.",
    permissions: [
      "clients.read",
      "clients.write",
      "leads.read",
      "leads.write",
      "leads.manage",
      "deals.read",
      "deals.write",
      "deals.manage",
      "quotations.read",
      "quotations.write",
      "projects.read",
      "tasks.read",
      "invoices.read",
      "payments.read",
      "products.read",
      "support.read",
      "support.write",
      "communications.read",
      "communications.write",
      "campaigns.read",
      "campaigns.write",
      "kb.read",
      "kb.write",
      "documents.read",
      "documents.write",
      "automation.read",
      "integrations.read",
      "reports.read",
      "users.read",
      "custom.read",
    ],
  },
  {
    key: "sales_executive",
    name: "Sales Executive",
    description: "Works leads and deals, sees client context and own tasks.",
    permissions: [
      "clients.read",
      "clients.write",
      "leads.read",
      "leads.write",
      "deals.read",
      "deals.write",
      "quotations.read",
      "quotations.write",
      "tasks.read",
      "tasks.write",
      "time.read",
      "time.write",
      "projects.read",
      "products.read",
      "support.read",
      "support.write",
      "communications.read",
      "communications.write",
      "campaigns.read",
      "campaigns.write",
      "kb.read",
      "documents.read",
      "documents.write",
      "custom.read",
    ],
  },
  {
    key: "finance_manager",
    name: "Finance Manager",
    description: "Invoices, payments, expenses and financial reporting.",
    permissions: [
      "clients.read",
      "invoices.read",
      "invoices.write",
      "invoices.manage",
      "payments.read",
      "payments.write",
      "payments.manage",
      "expenses.read",
      "expenses.write",
      "expenses.manage",
      "quotations.read",
      "reports.read",
      "deals.read",
      "projects.read",
      "audit.read",
      "products.read",
      "communications.read",
      "kb.read",
      "documents.read",
      "documents.write",
      "automation.read",
      "integrations.read",
      "custom.read",
    ],
  },
  {
    key: "project_manager",
    name: "Project Manager",
    description: "Delivery: projects, tasks and team workload.",
    permissions: [
      "clients.read",
      "projects.read",
      "projects.write",
      "projects.manage",
      "time.read",
      "time.write",
      "time.manage",
      "tasks.read",
      "tasks.write",
      "tasks.manage",
      "reports.read",
      "deals.read",
      "support.read",
      "quotations.read",
      "communications.read",
      "communications.write",
      "campaigns.read",
      "campaigns.write",
      "kb.read",
      "documents.read",
      "documents.write",
      "custom.read",
    ],
  },
  {
    key: "employee",
    name: "Employee",
    description: "Sees assigned work only: tasks and project context.",
    permissions: [
      "tasks.read",
      "time.read",
      "time.write",
      "tasks.write",
      "projects.read",
      "clients.read",
      "support.read",
      "kb.read",
      "communications.read",
      "documents.read",
      "custom.read",
    ],
  },
];
