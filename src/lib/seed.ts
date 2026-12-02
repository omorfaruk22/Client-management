import {
  createClient,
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
  listDeals,
  listLeads,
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

export async function ensureDemoData() {
  const roles = await ensureSystemRoles();
  const existing = await findUserByEmail(DEMO_EMAIL);

  if (existing) {
    if (!existing.roleId && roles.super_admin) {
      await updateUser(existing.id, { roleId: roles.super_admin.id });
    }
    await ensureTeam(roles);
    await ensurePipeline();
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
