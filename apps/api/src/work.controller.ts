import { Controller, Get, Query } from "@nestjs/common";
import { Require } from "./auth";
import {
  listAutomationRuns,
  listDeals,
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

  @Get("automation/runs")
  @Require("automation.read")
  async runs() {
    return { data: await listAutomationRuns(50) };
  }
}
