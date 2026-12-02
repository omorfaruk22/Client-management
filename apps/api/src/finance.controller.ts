import { Controller, Get, NotFoundException, Param, Query } from "@nestjs/common";
import { Require } from "./auth";
import {
  getInvoice,
  listExpenses,
  listInvoices,
  listPayments,
  listProducts,
  reportData,
} from "../../../src/lib/repo";

@Controller()
export class FinanceController {
  @Get("invoices")
  @Require("invoices.read")
  async invoices(@Query("status") status?: string, @Query("clientId") clientId?: string) {
    const invoices = await listInvoices("", { status, clientId });
    return { data: invoices, count: invoices.length };
  }

  @Get("invoices/:id")
  @Require("invoices.read")
  async invoice(@Param("id") id: string) {
    const invoice = await getInvoice("", id);
    if (!invoice) throw new NotFoundException("Invoice not found");
    return { data: invoice };
  }

  @Get("payments")
  @Require("payments.read")
  async payments() {
    return { data: await listPayments() };
  }

  @Get("expenses")
  @Require("expenses.read")
  async expenses(@Query("status") status?: string) {
    return { data: await listExpenses({ status }) };
  }

  @Get("products")
  @Require("products.read")
  async products() {
    return { data: await listProducts() };
  }

  @Get("reports")
  @Require("reports.read")
  async reports() {
    return { data: await reportData() };
  }
}
