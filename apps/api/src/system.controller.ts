import { Controller, Get } from "@nestjs/common";
import { Public } from "./auth";
import { getStore } from "../../../src/lib/store";
import { listUsers, listClients, listInvoices, listTickets, listProjects } from "../../../src/lib/repo";

@Controller("health")
export class SystemController {
  /** Public readiness probe — no session required. */
  @Public()
  @Get()
  async health() {
    const store = await getStore();
    const [users, clients, invoices, tickets, projects] = await Promise.all([
      listUsers(),
      listClients(""),
      listInvoices(""),
      listTickets(),
      listProjects(""),
    ]);
    return {
      ok: true,
      service: "clientdesk-api",
      version: "v1",
      driver: store.driver,
      counts: {
        users: users.length,
        clients: clients.length,
        invoices: invoices.length,
        tickets: tickets.length,
        projects: projects.length,
      },
      time: new Date().toISOString(),
    };
  }
}
