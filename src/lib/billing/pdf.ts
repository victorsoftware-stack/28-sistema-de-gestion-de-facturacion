import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { calculateBalanceDue } from './calculator';

export interface PdfInvoiceData {
  number: string;
  type: 'invoice' | 'quote' | 'credit_note' | 'debit_note';
  status: string;
  issueDate: Date;
  dueDate: Date | null;
  currency: string;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  amountPaid: string;
  verificationToken: string | null;
  notes: string | null;
  company: {
    legalName: string;
    taxId: string;
    addressLine1: string;
    city: string;
    country: string;
    email: string;
    phone: string | null;
  };
  client: {
    name: string;
    taxIdType: string;
    taxId: string;
    email: string | null;
    addressLine1: string | null;
    city: string | null;
    country: string | null;
  };
  lines: Array<{
    description: string;
    quantity: string;
    unitPrice: string;
    discountPercent: string;
    taxRateSnapshot: string;
    lineTax: string;
    lineTotal: string;
  }>;
}

const LABELS = {
  es: {
    invoice: 'FACTURA DE VENTA',
    quote: 'COTIZACIÓN / PROFORMA',
    credit_note: 'NOTA CRÉDITO',
    debit_note: 'NOTA DÉBITO',
    issuedTo: 'FACTURAR A',
    issueDate: 'Fecha emisión',
    dueDate: 'Vencimiento',
    status: 'Estado',
    description: 'Descripción',
    qty: 'Cant.',
    unitPrice: 'P. Unit',
    tax: 'Imp.',
    total: 'Total',
    subtotal: 'Subtotal',
    discount: 'Descuento',
    taxTotal: 'Impuestos',
    grandTotal: 'TOTAL',
    paid: 'Pagado',
    balance: 'Saldo Pendiente',
    notes: 'Observaciones',
    verify: 'Código de verificación',
  },
  en: {
    invoice: 'SALES INVOICE',
    quote: 'QUOTATION / PROFORMA',
    credit_note: 'CREDIT NOTE',
    debit_note: 'DEBIT NOTE',
    issuedTo: 'BILL TO',
    issueDate: 'Issue Date',
    dueDate: 'Due Date',
    status: 'Status',
    description: 'Description',
    qty: 'Qty',
    unitPrice: 'Unit Price',
    tax: 'Tax',
    total: 'Total',
    subtotal: 'Subtotal',
    discount: 'Discount',
    taxTotal: 'Taxes',
    grandTotal: 'TOTAL',
    paid: 'Amount Paid',
    balance: 'Balance Due',
    notes: 'Notes',
    verify: 'Verification Token',
  },
};

export async function generateInvoicePdf(data: PdfInvoiceData, lang: 'es' | 'en' = 'es'): Promise<Uint8Array> {
  const t = LABELS[lang];
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const navy = rgb(0.06, 0.14, 0.28);
  const emerald = rgb(0.04, 0.45, 0.34);
  const slate = rgb(0.35, 0.4, 0.48);
  const lightBg = rgb(0.95, 0.97, 0.99);
  const white = rgb(1, 1, 1);

  const { height } = page.getSize();
  let y = height - 48;

  // Header band
  page.drawRectangle({ x: 0, y: height - 96, width: 595.28, height: 96, color: navy });
  page.drawText(sanitizePlainText(data.company.legalName, 60), {
    x: 42,
    y: height - 42,
    size: 16,
    font: fontBold,
    color: white,
  });
  page.drawText(
    `${sanitizePlainText(data.company.taxId, 30)} · ${sanitizePlainText(data.company.city, 30)}, ${sanitizePlainText(data.company.country, 30)}`,
    { x: 42, y: height - 60, size: 9, font, color: rgb(0.8, 0.85, 0.92) },
  );
  page.drawText(sanitizePlainText(data.company.email, 50), {
    x: 42,
    y: height - 74,
    size: 9,
    font,
    color: rgb(0.8, 0.85, 0.92),
  });

  const docTitle = t[data.type];
  page.drawText(docTitle, {
    x: 370,
    y: height - 42,
    size: 12,
    font: fontBold,
    color: rgb(0.45, 0.9, 0.72),
  });
  page.drawText(sanitizePlainText(data.number, 30), {
    x: 370,
    y: height - 62,
    size: 15,
    font: fontBold,
    color: white,
  });

  y = height - 125;

  // Client & dates box
  page.drawRectangle({ x: 42, y: y - 62, width: 511, height: 74, color: lightBg });
  page.drawText(t.issuedTo, { x: 54, y: y - 4, size: 8, font: fontBold, color: emerald });
  page.drawText(sanitizePlainText(data.client.name, 55), {
    x: 54,
    y: y - 20,
    size: 11,
    font: fontBold,
    color: navy,
  });
  page.drawText(`${sanitizePlainText(data.client.taxIdType, 10)}: ${sanitizePlainText(data.client.taxId, 30)}`, {
    x: 54,
    y: y - 35,
    size: 9,
    font,
    color: slate,
  });
  const addr = [data.client.addressLine1, data.client.city, data.client.country].filter(Boolean).join(', ');
  page.drawText(sanitizePlainText(addr, 70), {
    x: 54,
    y: y - 49,
    size: 9,
    font,
    color: slate,
  });

  const fmtDate = (d: Date) => new Date(d).toISOString().slice(0, 10);
  page.drawText(`${t.issueDate}: ${fmtDate(data.issueDate)}`, {
    x: 380,
    y: y - 20,
    size: 9,
    font,
    color: navy,
  });
  if (data.dueDate) {
    page.drawText(`${t.dueDate}: ${fmtDate(data.dueDate)}`, {
      x: 380,
      y: y - 35,
      size: 9,
      font,
      color: navy,
    });
  }
  page.drawText(`${t.status}: ${data.status.toUpperCase()}`, {
    x: 380,
    y: y - 50,
    size: 9,
    font: fontBold,
    color: emerald,
  });

  y -= 92;

  // Table Header
  page.drawRectangle({ x: 42, y: y - 6, width: 511, height: 22, color: navy });
  page.drawText(t.description, { x: 50, y: y, size: 9, font: fontBold, color: white });
  page.drawText(t.qty, { x: 290, y: y, size: 9, font: fontBold, color: white });
  page.drawText(t.unitPrice, { x: 345, y: y, size: 9, font: fontBold, color: white });
  page.drawText(t.tax, { x: 420, y: y, size: 9, font: fontBold, color: white });
  page.drawText(t.total, { x: 485, y: y, size: 9, font: fontBold, color: white });

  y -= 24;

  for (const line of data.lines.slice(0, 22)) {
    page.drawText(sanitizePlainText(line.description, 44), {
      x: 50,
      y,
      size: 9,
      font,
      color: navy,
    });
    page.drawText(Number(line.quantity).toFixed(2), {
      x: 290,
      y,
      size: 9,
      font,
      color: slate,
    });
    page.drawText(`${data.currency} ${Number(line.unitPrice).toFixed(2)}`, {
      x: 345,
      y,
      size: 9,
      font,
      color: slate,
    });
    page.drawText(`${(Number(line.taxRateSnapshot) * 100).toFixed(0)}%`, {
      x: 420,
      y,
      size: 9,
      font,
      color: slate,
    });
    page.drawText(`${data.currency} ${Number(line.lineTotal).toFixed(2)}`, {
      x: 485,
      y,
      size: 9,
      font: fontBold,
      color: navy,
    });
    y -= 20;
  }

  y -= 14;
  page.drawLine({
    start: { x: 330, y: y + 8 },
    end: { x: 553, y: y + 8 },
    thickness: 1,
    color: rgb(0.82, 0.86, 0.9),
  });

  const summaryRows: Array<[string, string, boolean]> = [
    [t.subtotal, `${data.currency} ${data.subtotal}`, false],
    [t.discount, `- ${data.currency} ${data.discountTotal}`, false],
    [t.taxTotal, `${data.currency} ${data.taxTotal}`, false],
    [t.grandTotal, `${data.currency} ${data.total}`, true],
    [t.paid, `${data.currency} ${data.amountPaid}`, false],
    [t.balance, `${data.currency} ${calculateBalanceDue(data.total, data.amountPaid)}`, true],
  ];

  for (const [label, val, bold] of summaryRows) {
    y -= 16;
    page.drawText(label, {
      x: 340,
      y,
      size: bold ? 10 : 9,
      font: bold ? fontBold : font,
      color: bold ? navy : slate,
    });
    page.drawText(val, {
      x: 465,
      y,
      size: bold ? 10 : 9,
      font: bold ? fontBold : font,
      color: bold ? emerald : navy,
    });
  }

  if (data.notes) {
    y -= 34;
    page.drawText(t.notes, { x: 42, y, size: 9, font: fontBold, color: navy });
    page.drawText(sanitizePlainText(data.notes, 180), { x: 42, y: y - 14, size: 8.5, font, color: slate });
  }

  if (data.verificationToken) {
    page.drawText(`${t.verify}: ${data.verificationToken}`, {
      x: 42,
      y: 36,
      size: 8,
      font,
      color: slate,
    });
  }

  return pdfDoc.save();
}
