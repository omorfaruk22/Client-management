import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type LineItem = { description: string; quantity: number; unitPriceCents: number };

type SalesDoc = {
  kind: "Invoice" | "Quotation";
  number: string;
  status: string;
  customer: {
    name: string;
    company?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  };
  issueLabel: string;
  issueDate: string;
  dueLabel: string;
  dueDate: string;
  items: LineItem[];
  subtotalCents: number;
  taxRate: number;
  taxCents: number;
  totalCents: number;
  paidCents?: number;
  balanceCents?: number;
  notes?: string | null;
  currency: string;
};

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const INK = rgb(0.09, 0.11, 0.17);
const MUTED = rgb(0.42, 0.45, 0.5);
const LINE = rgb(0.87, 0.89, 0.92);
const BRAND = rgb(0.05, 0.45, 0.42);

const company = () => process.env.COMPANY_NAME?.trim() || "ClientDesk";

const money = (cents: number, currency: string) => {
  const amount = (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency === "BDT" ? "BDT " : `${currency} `}${amount}`;
};

export async function buildSalesPdf(doc: SalesDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([A4.width, A4.height]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const right = A4.width - MARGIN;
  let y = A4.height - MARGIN;

  const text = (
    value: string,
    x: number,
    yy: number,
    options: { size?: number; bold?: boolean; color?: typeof INK; align?: "left" | "right" } = {},
  ) => {
    const size = options.size ?? 10;
    const used = options.bold ? bold : font;
    const safe = value.replace(/[^\x20-\x7E]/g, "-");
    const width = used.widthOfTextAtSize(safe, size);
    const drawX = options.align === "right" ? x - width : x;
    page.drawText(safe, { x: drawX, y: yy, size, font: used, color: options.color ?? INK });
    return width;
  };

  // Header
  text(company(), MARGIN, y - 6, { size: 18, bold: true });
  text("Client management workspace", MARGIN, y - 22, { size: 9, color: MUTED });
  text(doc.kind.toUpperCase(), right, y - 10, { size: 22, bold: true, color: BRAND, align: "right" });
  text(doc.number, right, y - 26, { size: 10, color: MUTED, align: "right" });
  y -= 56;

  page.drawLine({ start: { x: MARGIN, y }, end: { x: right, y }, thickness: 1, color: LINE });
  y -= 24;

  // Parties
  text("BILL TO", MARGIN, y, { size: 8, bold: true, color: MUTED });
  text(doc.customer.name, MARGIN, y - 14, { size: 11, bold: true });
  let partyY = y - 28;
  for (const line of [doc.customer.company, doc.customer.email, doc.customer.phone, doc.customer.address]) {
    if (!line) continue;
    text(line, MARGIN, partyY, { size: 9, color: MUTED });
    partyY -= 12;
  }

  text("DETAILS", right, y, { size: 8, bold: true, color: MUTED, align: "right" });
  const detailRows: Array<[string, string]> = [
    ["Status", doc.status],
    [doc.issueLabel, doc.issueDate],
    [doc.dueLabel, doc.dueDate],
    ["Currency", doc.currency],
  ];
  let detailY = y - 14;
  for (const [label, value] of detailRows) {
    text(label, right - 120, detailY, { size: 9, color: MUTED });
    text(value, right, detailY, { size: 9, align: "right" });
    detailY -= 12;
  }

  y = Math.min(partyY, detailY) - 18;

  // Table header
  const cols = { desc: MARGIN, qty: 380, unit: 470, total: right };
  page.drawRectangle({
    x: MARGIN,
    y: y - 6,
    width: right - MARGIN,
    height: 22,
    color: rgb(0.96, 0.97, 0.97),
  });
  text("DESCRIPTION", cols.desc + 6, y, { size: 8, bold: true, color: MUTED });
  text("QTY", cols.qty, y, { size: 8, bold: true, color: MUTED, align: "right" });
  text("UNIT PRICE", cols.unit, y, { size: 8, bold: true, color: MUTED, align: "right" });
  text("AMOUNT", cols.total - 6, y, { size: 8, bold: true, color: MUTED, align: "right" });
  y -= 24;

  for (const item of doc.items) {
    if (y < 180) break;
    const description = item.description.length > 52 ? `${item.description.slice(0, 51)}…` : item.description;
    text(description, cols.desc + 6, y, { size: 9.5 });
    text(String(item.quantity), cols.qty, y, { size: 9.5, align: "right" });
    text(money(item.unitPriceCents, doc.currency), cols.unit, y, { size: 9.5, align: "right" });
    text(money(item.quantity * item.unitPriceCents, doc.currency), cols.total - 6, y, {
      size: 9.5,
      align: "right",
    });
    y -= 18;
    page.drawLine({ start: { x: MARGIN, y: y + 6 }, end: { x: right, y: y + 6 }, thickness: 0.5, color: LINE });
  }

  y -= 10;
  const totals: Array<[string, string, boolean]> = [
    ["Subtotal", money(doc.subtotalCents, doc.currency), false],
    [`Tax (${doc.taxRate}%)`, money(doc.taxCents, doc.currency), false],
    ["Total", money(doc.totalCents, doc.currency), true],
  ];
  if (doc.paidCents !== undefined) {
    totals.push(["Paid", money(doc.paidCents, doc.currency), false]);
    totals.push(["Balance due", money(doc.balanceCents ?? 0, doc.currency), true]);
  }

  for (const [label, value, strong] of totals) {
    text(label, cols.unit - 40, y, { size: strong ? 10 : 9, bold: strong, color: strong ? INK : MUTED });
    text(value, cols.total - 6, y, { size: strong ? 10 : 9, bold: strong, align: "right" });
    y -= strong ? 20 : 16;
  }

  if (doc.notes) {
    y -= 6;
    text("NOTES", MARGIN, y, { size: 8, bold: true, color: MUTED });
    const words = doc.notes.split(/\s+/);
    let line = "";
    let noteY = y - 14;
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, 9) > right - MARGIN - 20) {
        text(line, MARGIN, noteY, { size: 9, color: MUTED });
        noteY -= 12;
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) text(line, MARGIN, noteY, { size: 9, color: MUTED });
  }

  page.drawLine({ start: { x: MARGIN, y: 70 }, end: { x: right, y: 70 }, thickness: 0.5, color: LINE });
  text(`${company()} - generated ${new Date().toISOString().slice(0, 10)}`, MARGIN, 56, {
    size: 8,
    color: MUTED,
  });
  text("Amounts in minor units are stored as integers; totals never round twice.", right, 56, {
    size: 8,
    color: MUTED,
    align: "right",
  });

  return pdf.save();
}
