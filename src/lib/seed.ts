import {
  createClient,
  createInvoice,
  createNote,
  createProject,
  createTask,
  createUser,
  findUserByEmail,
  listTasks,
  updateTask,
} from "./repo";
import { hashPassword } from "./auth";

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
export async function ensureDemoData() {
  const existing = await findUserByEmail(DEMO_EMAIL);
  if (existing) return false;

  const user = await createUser({
    name: "Omar Faruk",
    email: DEMO_EMAIL,
    passwordHash: await hashPassword(DEMO_PASSWORD),
    company: "Northstar Studio",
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

  return true;
}
