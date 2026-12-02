import { Controller, Get, Query } from "@nestjs/common";
import { Require } from "./auth";
import {
  listAutomationRuns,
  listCampaigns,
  listCustomFields,
  listChannelMessages,
  listDeals,
  listTimeEntries,
  listLeads,
  listProjects,
  listTasks,
  listTickets,
} from "../../../src/lib/repo";

@Controller()
export class WorkController {
  @Get("leads")
  @Require("leads.read")
  async leads() {
    return { data: await listLeads() };
  }

  @Get("deals")
  @Require("deals.read")
  async deals() {
    return { data: await listDeals() };
  }

  @Get("projects")
  @Require("projects.read")
  async projects() {
    return { data: await listProjects("") };
  }

  @Get("tasks")
  @Require("tasks.read")
  async tasks() {
    return { data: await listTasks("") };
  }

  @Get("tickets")
  @Require("support.read")
  async tickets(@Query("status") status?: string) {
    return { data: await listTickets({ status }) };
  }

  @Get("time-entries")
  @Require("time.read")
  async timeEntries(@Query("projectId") projectId?: string) {
    const rows = await listTimeEntries({ projectId: projectId || undefined, limit: 100 });
    return { data: rows, count: rows.length };
  }

  /** Workspace-defined custom fields, so external tools can render the same forms. */
  @Get("custom-fields")
  @Require("custom.read")
  async customFields(@Query("entity") entity?: string) {
    const rows = await listCustomFields(
      entity === "client" || entity === "project" || entity === "invoice"
        ? entity
        : undefined,
    );
    return { data: rows, count: rows.length };
  }

  @Get("automation/runs")
  @Require("automation.read")
  async runs() {
    return { data: await listAutomationRuns(50) };
  }

  /** Campaigns and their per-recipient delivery log. */
  @Get("campaigns")
  @Require("campaigns.read")
  async campaigns() {
    const rows = await listCampaigns();
    return { data: rows, count: rows.length };
  }

  @Get("messages")
  @Require("campaigns.read")
  async messages(@Query("channel") channel?: string) {
    const rows = await listChannelMessages({
      channel: channel === "sms" || channel === "whatsapp" || channel === "email" ? channel : undefined,
      limit: 50,
    });
    return { data: rows, count: rows.length };
  }
}
