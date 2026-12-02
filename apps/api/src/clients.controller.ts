import { Body, Controller, Get, Param, Post, Query, Req, NotFoundException } from "@nestjs/common";
import { Require, type AuthedRequest } from "./auth";
import {
  createInteraction,
  getClient,
  listClients,
  listContacts,
  listInteractions,
} from "../../../src/lib/repo";
import type { InteractionType } from "../../../src/lib/types";

@Controller("clients")
export class ClientsController {
  @Get()
  @Require("clients.read")
  async list(@Query("search") search?: string, @Query("status") status?: string) {
    const clients = await listClients("", { search, status });
    return { data: clients, count: clients.length };
  }

  @Get(":id")
  @Require("clients.read")
  async detail(@Param("id") id: string, @Req() request: AuthedRequest) {
    const client = await getClient(request.user.id, id);
    if (!client) throw new NotFoundException("Client not found");
    const [contacts, interactions] = await Promise.all([
      listContacts(id),
      listInteractions({ clientId: id, limit: 20 }),
    ]);
    return { data: { ...client, contacts, interactions } };
  }

  @Get(":id/interactions")
  @Require("communications.read")
  async timeline(@Param("id") id: string) {
    return { data: await listInteractions({ clientId: id, limit: 50 }) };
  }

  @Post(":id/interactions")
  @Require("communications.write")
  async logInteraction(
    @Param("id") id: string,
    @Body()
    body: { type?: InteractionType; subject?: string; body?: string; durationMinutes?: number },
    @Req() request: AuthedRequest,
  ) {
    const interaction = await createInteraction(request.user.id, request.user.name, {
      clientId: id,
      type: body.type ?? "call",
      subject: body.subject ?? "API interaction",
      body: body.body ?? null,
      durationMinutes: body.durationMinutes ?? null,
    });
    return { data: interaction };
  }
}
