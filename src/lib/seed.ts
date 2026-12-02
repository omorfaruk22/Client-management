import {
  createClient,
  createCustomField,
  createDeal,
  createInvoice,
  createLead,
  createNote,
  createProject,
  createRole,
  createTask,
  createUser,
  findUserByEmail,
  listClients,
  listCustomFields,
  listDeals,
  listInvoices,
  listLeads,
  listProducts,
  listQuotations,
  listExpenses,
  listTickets,
  createProduct,
  createQuotation,
  createExpense,
  createTicket,
  createContact,
  createArticle,
  createAutomationRule,
  createInteraction,
  listArticles,
  listAutomationRules,
  listInteractions,
  recordPayment,
  updateRole,
  allRoleDocs,
  allUserDocs,
  reassignUserRole,
  removeRoleById,
  removeUserById,
  listRoles,
  listTasks,
  updateTask,
  updateUser,
} from "./repo";
import { validateDefinition } from "./custom-fields";
import { hashPassword } from "./auth";
import { SYSTEM_ROLES, type SystemRole } from "./permissions";

export const DEMO_USER_ID = "seed-user-demo";
export const DEMO_EMAIL = "demo@clientdesk.app";
export const DEMO_PASSWORD = "demo1234";

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

const cents = (amount: number) => Math.round(amount * 100);

/**
 * Creates a fully populated demo workspace the first time the app runs.
 * Safe to call on every request: it exits early once the demo user exists.
 */
type RoleMap = Record<string, { id: string; name: string }>;

/**
 * Keeps exactly one row per built-in role. Rows use deterministic ids so
 * concurrent cold-start seeding converges instead of duplicating.
 */
export async function ensureSystemRoles(): Promise<RoleMap> {
  const map: RoleMap = {};

  for (const role of SYSTEM_ROLES as SystemRole[]) {
    const fixedId = `role-${role.key}`;
    const all = await allRoleDocs();
    const canonical = all.find((item) => item.id === fixedId);

    if (!canonical) {
      const created = await createRole({
        id: fixedId,
        key: role.key,
        name: role.name,
        description: role.description,
        permissions: role.permissions,
        isSystem: true,
      });
      map[role.key] = { id: created.id, name: created.name };
    } else {
      map[role.key] = { id: canonical.id, name: canonical.name };
      // Built-in roles are owned by the application: keep them in sync when the
      // permission catalogue grows, so nobody silently loses access to a module.
      const same =
        canonical.permissions.length === role.permissions.length &&
        role.permissions.every((permission) =>
          canonical.permissions.includes(permission),
        );
      if (!same || canonical.description !== role.description) {
        await updateRole(canonical.id, {
          permissions: role.permissions,
          description: role.description,
        });
      }
    }

    // Collapse legacy duplicates created before ids were deterministic.
    for (const duplicate of all) {
      if (duplicate.key !== role.key || duplicate.id === fixedId) continue;
      for (const user of await allUserDocs()) {
        if (user.roleId === duplicate.id) {
          await reassignUserRole(user.id, fixedId);
        }
      }
      await removeRoleById(duplicate.id);
    }
  }

  return map;
}

const SEED_TEAM = [
  { id: "seed-user-sales", name: "Nusrat Jahan", email: "sales@clientdesk.app", role: "sales_manager", department: "Sales" },
  { id: "seed-user-finance", name: "Rakib Hasan", email: "finance@clientdesk.app", role: "finance_manager", department: "Finance" },
  { id: "seed-user-pm", name: "Priya Das", email: "pm@clientdesk.app", role: "project_manager", department: "Delivery" },
  { id: "seed-user-agent", name: "Shakib Al", email: "agent@clientdesk.app", role: "sales_executive", department: "Sales" },
];

async function ensureTeam(roles: RoleMap) {
  for (const member of SEED_TEAM) {
    const existing = (await allUserDocs()).find(
      (user) => user.id === member.id || user.email === member.email,
    );

    if (!existing) {
      await createUser({
        id: member.id,
        name: member.name,
        email: member.email,
        passwordHash: await hashPassword(DEMO_PASSWORD),
        company: "Northstar Studio",
        roleId: roles[member.role]?.id ?? null,
        department: member.department,
      });
    } else if (!existing.roleId && roles[member.role]) {
      await reassignUserRole(existing.id, roles[member.role].id);
    }

    // Remove legacy duplicates for this email, keeping the deterministic row.
    const keepId = existing?.id ?? member.id;
    for (const duplicate of await allUserDocs()) {
      if (duplicate.email === member.email && duplicate.id !== keepId) {
        await removeUserById(duplicate.id);
      }
    }
  }

  await dedupeDemoUser(roles);
}

/** Collapses duplicate copies of the demo account created by concurrent seeding. */
async function dedupeDemoUser(roles: RoleMap) {
  const copies = (await allUserDocs()).filter((user) => user.email === DEMO_EMAIL);
  if (copies.length <= 1) return;

  const keep = copies.find((user) => user.id === DEMO_USER_ID) ?? copies[0];
  for (const duplicate of copies) {
    if (duplicate.id !== keep.id) await removeUserById(duplicate.id);
  }
  if (roles.super_admin) await reassignUserRole(keep.id, roles.super_admin.id);
}

/**
 * A few starter custom fields so the feature is visible in a fresh workspace.
 * Idempotent: keys that already exist are left alone.
 */
export async function ensureCustomFields() {
  const specs = [
    { entity: "client", label: "VAT / BIN number", type: "text" },
    { entity: "client", label: "Client tier", type: "select", options: "Retainer, Project, One-off" },
    { entity: "project", label: "Contract type", type: "select", options: "Fixed price, Time & materials, Retainer" },
    { entity: "invoice", label: "PO number", type: "text" },
  ] as const;

  const existing = await listCustomFields();
  const actor = await findUserByEmail(DEMO_EMAIL);
  if (!actor) return;

  for (const spec of specs) {
    const parsed = validateDefinition(spec);
    if (!parsed.ok) continue;
    const taken = existing.some(
      (field) => field.entity === parsed.value.entity && field.key === parsed.value.key,
    );
    if (taken) continue;
    const created = await createCustomField(actor.id, parsed.value);
    if (created.ok) existing.push(created.field);
  }
}

export async function ensureDemoData() {
  const roles = await ensureSystemRoles();
  const existing = await findUserByEmail(DEMO_EMAIL);

  if (existing) {
    if (!existing.roleId && roles.super_admin) {
      await updateUser(existing.id, { roleId: roles.super_admin.id });
    }
    await ensureTeam(roles);
    await ensurePipeline();
    await ensureOperations();
    await ensureKnowledge();
    await ensureCustomFields();
    return false;
  }

  const user = await createUser({
    id: DEMO_USER_ID,
    name: "Omar Faruk",
    email: DEMO_EMAIL,
    passwordHash: await hashPassword(DEMO_PASSWORD),
    company: "Northstar Studio",
    roleId: roles.super_admin?.id ?? null,
    department: "Management",
  });

  const clients = await Promise.all([
    createClient(user.id, {
      name: "Ayesha Rahman",
      company: "Shohoj Foods",
      email: "ayesha@shohojfoods.com",
      phone: "+880 1711 203040",
      website: "shohojfoods.com",
      address: "Gulshan 2, Dhaka",
      status: "active",
      tags: "retainer,ecommerce",
      notes: "Prefers weekly Friday check-ins over WhatsApp.",
    }),
    createClient(user.id, {
      name: "Tanvir Ahmed",
      company: "ByteCraft Ltd.",
      email: "tanvir@bytecraft.io",
      phone: "+880 1812 556677",
      website: "bytecraft.io",
      address: "Banani, Dhaka",
      status: "active",
      tags: "web app,long-term",
      notes: "Technical contact is the CTO, Miraz.",
    }),
    createClient(user.id, {
      name: "Sabrina Karim",
      company: "Karim Legal",
      email: "sabrina@karimlegal.com",
      phone: "+880 1913 445566",
      address: "Agrabad, Chattogram",
      status: "lead",
      tags: "website,proposal",
      notes: "Asked for a proposal by next Tuesday.",
    }),
    createClient(user.id, {
      name: "Rifat Hossain",
      company: "Pixelwave",
      email: "rifat@pixelwave.agency",
      phone: "+880 1611 778899",
      website: "pixelwave.agency",
      status: "active",
      tags: "branding,design",
    }),
    createClient(user.id, {
      name: "Nusrat Jahan",
      company: "GreenLeaf Clinic",
      email: "nusrat@greenleaf.bd",
      phone: "+880 1521 334455",
      status: "inactive",
      tags: "maintenance",
      notes: "Contract paused until Q3 budget approval.",
    }),
    createClient(user.id, {
      name: "Imran Chowdhury",
      company: "Chowdhury Exports",
      email: "imran@cexports.com",
      phone: "+880 1733 990011",
      status: "lead",
      tags: "inbound",
    }),
  ]);

  const projects = await Promise.all([
    createProject(user.id, {
      clientId: clients[0].id,
      name: "Shohoj Foods storefront revamp",
      description:
        "New Next.js storefront with fast checkout, Bengali product copy and a delivery-slot picker.",
      status: "in_progress",
      budgetCents: cents(320000),
      startDate: day(-24),
      dueDate: day(18),
    }),
    createProject(user.id, {
      clientId: clients[1].id,
      name: "ByteCraft client portal",
      description:
        "Self-serve dashboard for ByteCraft customers: login, usage stats and billing history.",
      status: "review",
      budgetCents: cents(540000),
      startDate: day(-60),
      dueDate: day(-3),
    }),
    createProject(user.id, {
      clientId: clients[3].id,
      name: "Pixelwave brand refresh",
      description: "Logo suite, colour system and social templates.",
      status: "completed",
      budgetCents: cents(145000),
      startDate: day(-95),
      dueDate: day(-40),
    }),
    createProject(user.id, {
      clientId: clients[0].id,
      name: "Monthly retainer — marketing site",
      description: "Ongoing design and content support, 20 hours a month.",
      status: "in_progress",
      budgetCents: cents(85000),
      startDate: day(-120),
      dueDate: day(9),
    }),
    createProject(user.id, {
      clientId: clients[4].id,
      name: "GreenLeaf booking widget",
      description: "Appointment booking widget embedded in the clinic site.",
      status: "on_hold",
      budgetCents: cents(110000),
      startDate: day(-140),
      dueDate: day(30),
    }),
  ]);

  await createTask(user.id, {
    title: "Send proposal to Karim Legal",
    description: "Scope, timeline and three pricing tiers.",
    clientId: clients[2].id,
    priority: "high",
    dueDate: day(2),
  });
  await createTask(user.id, {
    title: "Checkout flow QA on mobile",
    projectId: projects[0].id,
    clientId: clients[0].id,
    status: "in_progress",
    priority: "high",
    dueDate: day(1),
  });
  await createTask(user.id, {
    title: "Migrate product images to CDN",
    projectId: projects[0].id,
    clientId: clients[0].id,
    status: "in_progress",
    priority: "medium",
    dueDate: day(5),
  });
  await createTask(user.id, {
    title: "Fix billing history pagination bug",
    description: "Reported by Miraz on the review call.",
    projectId: projects[1].id,
    clientId: clients[1].id,
    priority: "high",
    dueDate: day(-2),
  });
  await createTask(user.id, {
    title: "Final review call with ByteCraft",
    projectId: projects[1].id,
    clientId: clients[1].id,
    priority: "medium",
    dueDate: day(4),
  });
  await createTask(user.id, {
    title: "Draft retainer report for this month",
    projectId: projects[3].id,
    clientId: clients[0].id,
    priority: "low",
    dueDate: day(7),
  });
  await createTask(user.id, {
    title: "Collect testimonial from Pixelwave",
    clientId: clients[3].id,
    priority: "low",
    dueDate: day(12),
  });
  await createTask(user.id, {
    title: "Pause GreenLeaf sprint planning",
    projectId: projects[4].id,
    clientId: clients[4].id,
    priority: "low",
    dueDate: day(20),
  });
  await createTask(user.id, {
    title: "Follow up with Chowdhury Exports",
    clientId: clients[5].id,
    priority: "medium",
    dueDate: day(3),
  });
  await createTask(user.id, {
    title: "Write case study for Pixelwave launch",
    clientId: clients[3].id,
    priority: "low",
    dueDate: day(-6),
  });

  await createInvoice(user.id, {
    clientId: clients[1].id,
    projectId: projects[1].id,
    number: "INV-2026-0001",
    issueDate: day(-45),
    dueDate: day(-15),
    taxRate: 0,
    status: "paid",
    notes: "Milestone 1 — discovery and architecture.",
    items: [
      {
        description: "Discovery workshop & technical audit",
        quantity: 1,
        unitPriceCents: cents(90000),
      },
      {
        description: "Architecture blueprint",
        quantity: 1,
        unitPriceCents: cents(75000),
      },
    ],
  });

  await createInvoice(user.id, {
    clientId: clients[3].id,
    projectId: projects[2].id,
    number: "INV-2026-0002",
    issueDate: day(-35),
    dueDate: day(-5),
    taxRate: 0,
    status: "paid",
    notes: "Brand refresh — final payment.",
    items: [
      {
        description: "Logo suite & colour system",
        quantity: 1,
        unitPriceCents: cents(95000),
      },
      {
        description: "Social media templates",
        quantity: 12,
        unitPriceCents: cents(3500),
      },
    ],
  });

  await createInvoice(user.id, {
    clientId: clients[0].id,
    projectId: projects[0].id,
    number: "INV-2026-0003",
    issueDate: day(-20),
    dueDate: day(10),
    taxRate: 5,
    status: "sent",
    notes: "Storefront revamp — 50% upfront.",
    items: [
      {
        description: "Storefront design & build (phase 1)",
        quantity: 1,
        unitPriceCents: cents(160000),
      },
      {
        description: "Bengali content migration",
        quantity: 1,
        unitPriceCents: cents(25000),
      },
    ],
  });

  await createInvoice(user.id, {
    clientId: clients[0].id,
    projectId: projects[3].id,
    number: "INV-2026-0004",
    issueDate: day(-8),
    dueDate: day(2),
    taxRate: 0,
    status: "sent",
    notes: "Retainer — current month.",
    items: [
      {
        description: "Design & content retainer (20h)",
        quantity: 20,
        unitPriceCents: cents(4250),
      },
    ],
  });

  await createInvoice(user.id, {
    clientId: clients[1].id,
    projectId: projects[1].id,
    number: "INV-2026-0005",
    issueDate: day(-30),
    dueDate: day(-12),
    taxRate: 0,
    status: "overdue",
    notes: "Milestone 2 — build sprint 3.",
    items: [
      { description: "Portal build sprint 3", quantity: 1, unitPriceCents: cents(180000) },
      {
        description: "Third-party billing integration",
        quantity: 1,
        unitPriceCents: cents(60000),
      },
    ],
  });

  await createInvoice(user.id, {
    clientId: clients[4].id,
    projectId: projects[4].id,
    number: "INV-2026-0006",
    issueDate: day(-2),
    dueDate: day(28),
    taxRate: 0,
    status: "draft",
    notes: "Draft while the project is on hold.",
    items: [
      {
        description: "Booking widget — discovery",
        quantity: 1,
        unitPriceCents: cents(35000),
      },
    ],
  });

  await createNote(
    user.id,
    clients[0].id,
    "Ayesha wants the checkout to support cash-on-delivery first, cards later.",
  );
  await createNote(
    user.id,
    clients[1].id,
    "Miraz asked for SSO with Google Workspace — scope it for phase 2.",
  );
  await createNote(
    user.id,
    clients[2].id,
    "Proposal must include a Bangla + English content option.",
  );

  // Mark a couple of tasks as done so progress bars look alive.
  const taskList = await listTasks(user.id);
  for (const task of taskList.slice(-2)) {
    await updateTask(user.id, task.id, { status: "done" });
  }

  await ensureTeam(roles);
  await ensurePipeline();
  await ensureOperations();
  await ensureKnowledge();

  return true;
}

/** Seeds the lead funnel and sales pipeline once, if those collections are empty. */
export async function ensurePipeline() {
  const [leads, deals] = await Promise.all([listLeads(), listDeals()]);
  if (leads.length > 0 || deals.length > 0) return false;

  const demo = await findUserByEmail(DEMO_EMAIL);
  const sales = await findUserByEmail("sales@clientdesk.app");
  const agent = await findUserByEmail("agent@clientdesk.app");
  if (!demo) return false;

  const ownerA = sales?.id ?? demo.id;
  const ownerB = agent?.id ?? demo.id;

  const leadSeeds = [
    {
      name: "Farhan Kabir", company: "Kabir Textiles", email: "farhan@kabirtextiles.com",
      phone: "+880 1712 334455", source: "referral", service: "ERP integration",
      valueCents: cents(450000), priority: "high" as const, status: "qualified" as const,
      followUpDate: day(2), ownerId: ownerA,
      notes: "Wants a demo of the inventory module before signing.",
    },
    {
      name: "Mehjabin Chowdhury", company: "Glow Beauty", email: "hello@glowbeauty.bd",
      phone: "+880 1811 992233", source: "website", service: "E-commerce storefront",
      valueCents: cents(180000), priority: "medium" as const, status: "contacted" as const,
      followUpDate: day(4), ownerId: ownerB,
      notes: "Needs Bangla product pages and bKash checkout.",
    },
    {
      name: "Arif Mahmud", company: "Swift Logistics", email: "arif@swiftlogistics.com",
      phone: "+880 1911 556677", source: "linkedin", service: "Fleet tracking dashboard",
      valueCents: cents(620000), priority: "high" as const, status: "proposal" as const,
      followUpDate: day(-1), ownerId: ownerA,
      notes: "Proposal sent — decision expected this week.",
    },
    {
      name: "Tahsin Rahman", company: "Cafe Aroma", email: "tahsin@cafearoma.bd",
      phone: "+880 1611 223344", source: "walk-in", service: "Brand identity",
      valueCents: cents(85000), priority: "low" as const, status: "new" as const,
      followUpDate: day(1), ownerId: ownerB,
      notes: null,
    },
    {
      name: "Sadia Islam", company: "MediCare Plus", email: "sadia@medicareplus.bd",
      phone: "+880 1511 667788", source: "campaign", service: "Patient app",
      valueCents: cents(950000), priority: "high" as const, status: "negotiation" as const,
      followUpDate: day(3), ownerId: ownerA,
      notes: "Legal review in progress; pricing almost agreed.",
    },
    {
      name: "Rashed Khan", company: "Khan Real Estate", email: "rashed@khanre.com",
      phone: "+880 1311 445566", source: "referral", service: "Property listing portal",
      valueCents: cents(310000), priority: "medium" as const, status: "new" as const,
      followUpDate: day(5), ownerId: ownerB,
      notes: null,
    },
    {
      name: "Faria Noor", company: "Noor Fashion", email: "faria@noorfashion.com",
      phone: "+880 1411 778899", source: "instagram", service: "Social media retainer",
      valueCents: cents(60000), priority: "low" as const, status: "lost" as const,
      followUpDate: null, ownerId: ownerB,
      notes: "Went with a cheaper freelancer.",
      lostReason: "Budget",
    },
  ];

  for (const lead of leadSeeds) {
    await createLead(demo.id, lead);
  }

  const clients = await listClients(demo.id);
  const clientId = clients[0]?.id ?? null;

  const dealSeeds = [
    {
      name: "MediCare Plus — Patient app phase 1",
      valueCents: cents(950000), stage: "negotiation" as const, probability: 70,
      expectedCloseDate: day(12), ownerId: ownerA, clientId: clients[1]?.id ?? clientId,
    },
    {
      name: "Swift Logistics — Fleet dashboard",
      valueCents: cents(620000), stage: "proposal" as const, probability: 50,
      expectedCloseDate: day(20), ownerId: ownerA, clientId: clients[2]?.id ?? clientId,
    },
    {
      name: "Glow Beauty — Storefront build",
      valueCents: cents(180000), stage: "qualification" as const, probability: 30,
      expectedCloseDate: day(30), ownerId: ownerB, clientId: clients[3]?.id ?? clientId,
    },
    {
      name: "Shohoj Foods — Loyalty programme",
      valueCents: cents(240000), stage: "prospecting" as const, probability: 15,
      expectedCloseDate: day(45), ownerId: ownerB, clientId: clients[0]?.id ?? clientId,
    },
    {
      name: "ByteCraft — Portal phase 2",
      valueCents: cents(540000), stage: "won" as const, probability: 100,
      expectedCloseDate: day(-10), ownerId: ownerA, clientId: clients[1]?.id ?? clientId,
    },
    {
      name: "GreenLeaf — Booking widget",
      valueCents: cents(110000), stage: "lost" as const, probability: 0,
      expectedCloseDate: day(-25), ownerId: ownerB, clientId: clients[4]?.id ?? clientId,
      lostReason: "Project paused indefinitely",
    },
  ];

  for (const deal of dealSeeds) {
    await createDeal(demo.id, deal);
  }

  return true;
}

/** Seeds catalogue, quotations, expenses, contacts, tickets and payments once. */
export async function ensureOperations() {
  const [products, quotations, expenses, tickets, clients, invoices] = await Promise.all([
    listProducts(),
    listQuotations(),
    listExpenses(),
    listTickets(),
    listClients(DEMO_USER_ID),
    listInvoices(DEMO_USER_ID),
  ]);

  const demo = await findUserByEmail(DEMO_EMAIL);
  const sales = await findUserByEmail("sales@clientdesk.app");
  const finance = await findUserByEmail("finance@clientdesk.app");
  const pm = await findUserByEmail("pm@clientdesk.app");
  const agent = await findUserByEmail("agent@clientdesk.app");
  const actor = demo?.id ?? DEMO_USER_ID;

  if (products.length === 0) {
    const catalogue = [
      { name: "Brand identity package", sku: "SRV-BRAND", unit: "package", unitPriceCents: cents(180000), taxRate: 5, description: "Logo, palette, typography and a 20-page brand guide." },
      { name: "Website design & build", sku: "SRV-WEB", unit: "project", unitPriceCents: cents(320000), taxRate: 5, description: "Up to 8 pages, CMS-backed, responsive." },
      { name: "Mobile app sprint", sku: "SRV-APP", unit: "sprint", unitPriceCents: cents(450000), taxRate: 5, description: "Two-week product sprint with a demo at the end." },
      { name: "Monthly retainer — design", sku: "RET-DESIGN", unit: "month", unitPriceCents: cents(60000), taxRate: 5, description: "40 hours of design work each month." },
      { name: "SEO & analytics setup", sku: "SRV-SEO", unit: "project", unitPriceCents: cents(45000), taxRate: 5, description: "Technical audit, tracking plan, 3-month roadmap." },
    ];
    for (const item of catalogue) {
      await createProduct(actor, item);
    }
  }

  if (clients.length > 0 && quotations.length === 0) {
    const clientA = clients[0];
    const clientB = clients[1] ?? clients[0];
    const clientC = clients[2] ?? clients[0];
    await createQuotation(actor, {
      clientId: clientA.id,
      title: "Website redesign — phase 1",
      status: "accepted",
      taxRate: 5,
      validUntil: day(14),
      notes: "Includes two rounds of revisions and a handover session.",
      items: [
        { description: "Website design & build", quantity: 1, unitPriceCents: cents(320000) },
        { description: "SEO & analytics setup", quantity: 1, unitPriceCents: cents(45000) },
      ],
    });
    await createQuotation(actor, {
      clientId: clientB.id,
      title: "Brand identity refresh",
      status: "sent",
      taxRate: 5,
      validUntil: day(10),
      items: [
        { description: "Brand identity package", quantity: 1, unitPriceCents: cents(180000) },
        { description: "Extra stationery design", quantity: 2, unitPriceCents: cents(15000) },
      ],
    });
    await createQuotation(actor, {
      clientId: clientC.id,
      title: "Mobile app discovery",
      status: "draft",
      taxRate: 5,
      validUntil: day(20),
      notes: "Draft — waiting for the client's feature list.",
      items: [{ description: "Mobile app sprint", quantity: 1, unitPriceCents: cents(450000) }],
    });
  }

  if (expenses.length === 0) {
    const seeds = [
      { category: "Software", vendor: "Figma", description: "Team seats — annual plan", amountCents: cents(48000), status: "approved" as const, days: -5 },
      { category: "Travel", vendor: "Pathao", description: "Client visit — Chattogram", amountCents: cents(3200), status: "approved" as const, days: -3 },
      { category: "Marketing", vendor: "Meta", description: "Lead generation campaign", amountCents: cents(25000), status: "pending" as const, days: -1 },
      { category: "Equipment", vendor: "Star Tech", description: "Second monitor for design", amountCents: cents(18500), status: "pending" as const, days: -2 },
      { category: "Software", vendor: "Vercel", description: "Pro plan subscription", amountCents: cents(2400), status: "approved" as const, days: -12 },
    ];
    for (const seed of seeds) {
      const expense = await createExpense(actor, {
        category: seed.category,
        vendor: seed.vendor,
        description: seed.description,
        amountCents: seed.amountCents,
        spentAt: day(seed.days),
      });
      if (seed.status === "approved") {
        const { setExpenseStatus } = await import("./repo");
        await setExpenseStatus(actor, expense.id, "approved");
      }
    }
  }

  if (clients.length > 0 && tickets.length === 0) {
    const seeds = [
      { subject: "Invoice PDF shows the wrong billing address", priority: "high" as const, status: "open" as const, channel: "email", assignee: pm?.id },
      { subject: "Need two extra seats on the client portal", priority: "medium" as const, status: "in_progress" as const, channel: "portal", assignee: agent?.id },
      { subject: "Website is slow on mobile", priority: "high" as const, status: "waiting" as const, channel: "phone", assignee: pm?.id },
      { subject: "Update our logo on the dashboard", priority: "low" as const, status: "resolved" as const, channel: "portal", assignee: agent?.id },
    ];
    for (let index = 0; index < seeds.length; index += 1) {
      const seed = seeds[index];
      const client = clients[index % clients.length];
      const ticket = await createTicket(actor, {
        clientId: client.id,
        subject: seed.subject,
        description: "Reported by the client during a check-in call.",
        priority: seed.priority,
        channel: seed.channel,
        assigneeId: seed.assignee ?? actor,
      });
      const { updateTicket } = await import("./repo");
      await updateTicket(ticket.id, { status: seed.status });
    }
  }

  if (clients.length > 0) {
    const contacts = await Promise.all(clients.slice(0, 3).map((client) => listContactsFor(client.id)));
    if (contacts.every((list) => list.length === 0)) {
      const pairs = [
        { client: clients[0], name: "Farhan Kabir", title: "Managing Director", email: "farhan@kabirtextiles.com", phone: "+880 1712 334455", primary: true },
        { client: clients[1] ?? clients[0], name: "Mehjabin Chowdhury", title: "Head of Marketing", email: "hello@glowbeauty.bd", phone: "+880 1811 992233", primary: true },
        { client: clients[1] ?? clients[0], name: "Tanvir Ahmed", title: "Finance lead", email: "tanvir@glowbeauty.bd", phone: null, primary: false },
      ];
      for (const pair of pairs) {
        await createContact(actor, {
          clientId: pair.client.id,
          name: pair.name,
          title: pair.title,
          email: pair.email,
          phone: pair.phone,
          isPrimary: pair.primary,
        });
      }
    }
  }

  const paid = await listPayments();
  if (invoices.length > 0 && paid.length === 0) {
    const sent = invoices.filter((invoice) => ["sent", "overdue"].includes(invoice.status));
    const first = sent[0] ?? invoices[0];
    if (first && finance) {
      await recordPayment(finance.id, {
        invoiceId: first.id,
        amountCents: Math.round(first.totalCents * 0.4),
        method: "bank",
        reference: "BRAC-88213",
        paidAt: day(-6),
        notes: "40% advance received.",
      });
    }
    const second = sent[1];
    if (second) {
      await recordPayment((finance ?? demo)!.id, {
        invoiceId: second.id,
        amountCents: second.totalCents,
        method: "bkash",
        reference: "BK-77120",
        paidAt: day(-2),
      });
    }
  }

  return true;
}

async function listContactsFor(clientId: string) {
  const { listContacts } = await import("./repo");
  return listContacts(clientId);
}

async function listPayments() {
  const { listPayments: inner } = await import("./repo");
  return inner();
}

/** Seeds the communications log and knowledge base once. */
export async function ensureKnowledge() {
  const [interactions, articles, clients] = await Promise.all([
    listInteractions({ limit: 5 }),
    listArticles(),
    listClients(DEMO_USER_ID),
  ]);

  const demo = await findUserByEmail(DEMO_EMAIL);
  const sales = await findUserByEmail("sales@clientdesk.app");
  const pm = await findUserByEmail("pm@clientdesk.app");
  const actor = demo ?? null;
  if (!actor || clients.length === 0) return false;

  if (interactions.length === 0) {
    const seeds = [
      { type: "call" as const, subject: "Kick-off call — redesign scope", minutes: 35, days: -2, client: clients[0], owner: actor, body: "Agreed the sitemap, confirmed the CMS choice and set a two-week design window." },
      { type: "meeting" as const, subject: "Design review with stakeholders", minutes: 60, days: -5, client: clients[0], owner: pm ?? actor, body: "Three of five pages approved. Homepage hero needs another pass." },
      { type: "email" as const, subject: "Sent the revised quotation", minutes: null, days: -7, client: clients[1] ?? clients[0], owner: sales ?? actor, body: "Shared QTN with the updated scope and asked for confirmation by Friday." },
      { type: "whatsapp" as const, subject: "Payment reminder", minutes: null, days: -1, client: clients[2] ?? clients[0], owner: actor, body: "Client confirmed the bank transfer was initiated today." },
      { type: "note" as const, subject: "Renewal risk", minutes: null, days: -3, client: clients[1] ?? clients[0], owner: actor, body: "They mentioned budget freezes in Q1 — plan a check-in in February." },
    ];
    for (const seed of seeds) {
      await createInteraction(seed.owner.id, seed.owner.name, {
        clientId: seed.client.id,
        type: seed.type,
        subject: seed.subject,
        body: seed.body,
        occurredAt: new Date(Date.now() + seed.days * 86400000).toISOString(),
        durationMinutes: seed.minutes,
      });
    }
  }

  if ((await listAutomationRules()).length === 0) {
    await createAutomationRule(actor.id, {
      name: "Escalate high-priority tickets",
      trigger: "ticket.created",
      conditionField: "priority",
      conditionOperator: "eq",
      conditionValue: "high",
      actionType: "notify",
      actionValue: "admins",
      enabled: true,
    });
    await createAutomationRule(actor.id, {
      name: "Flag large invoices to the owner",
      trigger: "invoice.created",
      conditionField: "amount",
      conditionOperator: "gte",
      conditionValue: "50000",
      actionType: "notify",
      actionValue: "owner",
      enabled: true,
    });
  }

  if (articles.length === 0) {
    const seeds = [
      {
        category: "Billing",
        title: "How partial payments work",
        body: "An invoice keeps a running balance: total minus everything received, plus anything refunded.\n\n1. Open the invoice and use Record payment.\n2. Enter the amount actually received, the method and the reference.\n3. The invoice becomes Paid only when the balance reaches zero.\n4. A refund re-opens the balance and the invoice returns to Sent.\n\nMoney is stored in minor units, so totals never drift.",
      },
      {
        category: "Process",
        title: "Lead to cash in five steps",
        body: "1. Capture the lead with a source and an owner.\n2. Qualify it, then convert — that creates the client and a deal in one go.\n3. Send a quotation; convert the accepted one into an invoice.\n4. Record payments as they arrive.\n5. Watch Reports for invoiced vs collected.",
      },
      {
        category: "Onboarding",
        title: "Adding a teammate",
        body: "Go to Team → Add a teammate, pick a role and hand over the temporary password privately.\n\nRoles control what they can see and do. Custom roles live under Roles; built-in roles are managed by the app so new modules never silently disappear from them.",
      },
      {
        category: "Technical",
        title: "What the SLA clock means",
        body: "Every ticket gets an SLA deadline from its priority: high 4 hours, medium 24 hours, low 72 hours.\n\nWhen the deadline passes before the ticket is resolved or closed, the queue shows an SLA breach badge and the ticket turns up under Calendar as overdue.",
      },
    ];
    for (const seed of seeds) {
      await createArticle(actor.id, { ...seed, published: true });
    }
  }

  return true;
}
