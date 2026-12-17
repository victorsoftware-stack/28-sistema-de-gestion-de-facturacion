import crypto from 'node:crypto';
import { eq, desc, and, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import {
  addAmounts,
  calculateBalanceDue,
  calculateInvoiceTotals,
  compareAmounts,
  computeDueDate,
  type GlobalDiscountType,
} from './calculator';
import { sanitizePlainText } from '../security/sanitize';

export interface InvoiceLineInput {
  productId?: number | null;
  description: string;
  quantity: number | string;
  unitPrice?: number | string;
  discountPercent?: number | string;
  taxRateId?: number | null;
}

export interface CreateInvoiceInput {
  type: 'invoice' | 'quote';
  clientId: number;
  issueDate?: Date;
  paymentTerms?: 'cash' | 'net_15' | 'net_30' | 'net_60';
  discountType?: GlobalDiscountType;
  discountValue?: number | string;
  notes?: string | null;
  lines: InvoiceLineInput[];
  issueImmediately?: boolean;
}

export class BillingError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = 'BILLING_ERROR',
  ) {
    super(message);
    this.name = 'BillingError';
  }
}

async function resolveLinesFromCatalog(
  db: Db,
  rawLines: InvoiceLineInput[],
) {
  if (rawLines.length === 0) {
    throw new BillingError('At least one line item is required', 400, 'EMPTY_LINES');
  }

  const productIds = rawLines.map((l) => l.productId).filter((id): id is number => Boolean(id));
  const taxRateIds = rawLines.map((l) => l.taxRateId).filter((id): id is number => Boolean(id));

  const productMap = new Map<number, schema.Product>();
  if (productIds.length > 0) {
    const prods = await db
      .select()
      .from(schema.products)
      .where(inArray(schema.products.id, productIds));
    for (const p of prods) productMap.set(p.id, p);
  }

  const taxMap = new Map<number, schema.TaxRate>();
  if (taxRateIds.length > 0) {
    const rates = await db
      .select()
      .from(schema.taxRates)
      .where(inArray(schema.taxRates.id, taxRateIds));
    for (const r of rates) taxMap.set(r.id, r);
  }

  // Also load any default tax rates from products if line didn't specify taxRateId
  const extraTaxIds = Array.from(productMap.values())
    .map((p) => p.taxRateId)
    .filter((id): id is number => typeof id === 'number' && !taxMap.has(id));
  if (extraTaxIds.length > 0) {
    const extraRates = await db
      .select()
      .from(schema.taxRates)
      .where(inArray(schema.taxRates.id, extraTaxIds));
    for (const r of extraRates) taxMap.set(r.id, r);
  }

  return rawLines.map((line) => {
    const prod = line.productId ? productMap.get(line.productId) : undefined;
    if (line.productId && !prod) {
      throw new BillingError(`Product ${line.productId} not found`, 404, 'PRODUCT_NOT_FOUND');
    }

    const effectiveTaxId = line.taxRateId ?? prod?.taxRateId ?? null;
    const taxObj = effectiveTaxId ? taxMap.get(effectiveTaxId) : undefined;
    if (effectiveTaxId && !taxObj) {
      throw new BillingError(`Tax rate ${effectiveTaxId} not found`, 404, 'TAX_NOT_FOUND');
    }

    const unitPrice = prod ? prod.unitPrice : (line.unitPrice ?? 0);
    const description = sanitizePlainText(line.description || prod?.name || '', 300);
    if (!description) {
      throw new BillingError('Line description is required', 400, 'INVALID_LINE');
    }

    return {
      productId: prod?.id ?? null,
      description,
      quantity: String(line.quantity),
      unitPrice: String(unitPrice),
      discountPercent: String(line.discountPercent ?? 0),
      taxRateId: taxObj?.id ?? null,
      taxRate: taxObj ? taxObj.rate : '0.0000',
    };
  });
}

/**
 * Asigna el siguiente consecutivo dentro de una transacción con bloqueo de fila (`FOR UPDATE`).
 */
export async function allocateNextSequenceNumber(
  tx: Db,
  key: 'invoice' | 'quote' | 'credit_note' | 'debit_note' | 'payment',
): Promise<string> {
  const rows = await tx
    .select()
    .from(schema.numberingSequences)
    .where(eq(schema.numberingSequences.key, key))
    .for('update');

  let prefix = key === 'invoice' ? 'FAC' : key === 'quote' ? 'COT' : key === 'credit_note' ? 'NC' : key === 'debit_note' ? 'ND' : 'REC';
  let nextNum = 1;
  let padding = 5;

  if (rows.length === 0) {
    await tx.insert(schema.numberingSequences).values({
      key,
      prefix,
      lastNumber: 1,
      padding,
    });
  } else {
    prefix = rows[0].prefix;
    nextNum = Number(rows[0].lastNumber) + 1;
    padding = Number(rows[0].padding);
    await tx
      .update(schema.numberingSequences)
      .set({ lastNumber: nextNum, updatedAt: new Date() })
      .where(eq(schema.numberingSequences.key, key));
  }

  return `${prefix}-${String(nextNum).padStart(padding, '0')}`;
}

export async function createInvoiceDraftOrIssue(
  db: Db,
  userId: number,
  input: CreateInvoiceInput,
  ipAddress?: string,
) {
  const [client] = await db
    .select()
    .from(schema.clients)
    .where(and(eq(schema.clients.id, input.clientId), eq(schema.clients.active, true)))
    .limit(1);

  if (!client) {
    throw new BillingError('Client not found', 404, 'CLIENT_NOT_FOUND');
  }

  const [company] = await db.select().from(schema.companySettings).limit(1);
  const currency = company?.currency ?? 'USD';

  const resolvedLines = await resolveLinesFromCatalog(db, input.lines);
  const discountType = input.discountType ?? 'none';
  const discountValue = String(input.discountValue ?? '0');

  let calculated;
  try {
    calculated = calculateInvoiceTotals(
      resolvedLines.map((l) => ({
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent,
        taxRate: l.taxRate,
      })),
      discountType,
      discountValue,
    );
  } catch (err) {
    throw new BillingError((err as Error).message, 400, 'CALCULATION_ERROR');
  }

  const issueDate = input.issueDate ?? new Date();
  const paymentTerms = input.paymentTerms ?? 'net_30';
  const dueDate = computeDueDate(issueDate, paymentTerms);

  return db.transaction(async (tx) => {
    const number = input.issueImmediately
      ? await allocateNextSequenceNumber(tx as unknown as Db, input.type)
      : `DRAFT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const [created] = await tx
      .insert(schema.invoices)
      .values({
        number,
        type: input.type,
        status: input.issueImmediately ? 'issued' : 'draft',
        clientId: client.id,
        issueDate,
        dueDate,
        paymentTerms,
        currency,
        subtotal: calculated.subtotal,
        discountType,
        discountValue: Number(discountValue).toFixed(2),
        discountTotal: calculated.discountTotal,
        taxTotal: calculated.taxTotal,
        retentionTotal: '0.00',
        total: calculated.total,
        amountPaid: '0.00',
        verificationToken: input.issueImmediately ? crypto.randomUUID() : null,
        notes: sanitizePlainText(input.notes, 1000) || null,
        createdBy: userId,
        issuedAt: input.issueImmediately ? new Date() : null,
      })
      .returning();

    await tx.insert(schema.invoiceLines).values(
      resolvedLines.map((l, idx) => ({
        invoiceId: created.id,
        position: idx + 1,
        productId: l.productId,
        description: l.description,
        quantity: Number(l.quantity).toFixed(4),
        unitPrice: Number(l.unitPrice).toFixed(6),
        discountPercent: Number(l.discountPercent).toFixed(2),
        taxRateId: l.taxRateId,
        taxRateSnapshot: Number(l.taxRate).toFixed(4),
        lineSubtotal: calculated.lines[idx].lineSubtotal,
        lineDiscount: calculated.lines[idx].lineDiscount,
        lineTax: calculated.lines[idx].lineTax,
        lineTotal: calculated.lines[idx].lineTotal,
      })),
    );

    await tx.insert(schema.auditLog).values({
      userId,
      action: input.issueImmediately ? `${input.type}.issued` : `${input.type}.draft_created`,
      entityType: 'invoice',
      entityId: String(created.id),
      details: { number: created.number, total: created.total, clientId: client.id },
      ipAddress: ipAddress ?? null,
    });

    return created;
  });
}

export async function updateDraftInvoice(
  db: Db,
  invoiceId: number,
  userId: number,
  input: Partial<CreateInvoiceInput>,
  ipAddress?: string,
) {
  const [existing] = await db
    .select()
    .from(schema.invoices)
    .where(eq(schema.invoices.id, invoiceId))
    .limit(1);

  if (!existing) {
    throw new BillingError('Invoice not found', 404, 'INVOICE_NOT_FOUND');
  }
  if (existing.status !== 'draft') {
    throw new BillingError('Issued documents are immutable and cannot be edited', 409, 'IMMUTABLE_DOCUMENT');
  }

  const resolvedLines = input.lines
    ? await resolveLinesFromCatalog(db, input.lines)
    : null;

  return db.transaction(async (tx) => {
    let subtotal = existing.subtotal;
    let discountTotal = existing.discountTotal;
    let taxTotal = existing.taxTotal;
    let total = existing.total;
    const discountType = input.discountType ?? existing.discountType;
    const discountValue = input.discountValue !== undefined ? String(input.discountValue) : existing.discountValue;

    if (resolvedLines) {
      const calc = calculateInvoiceTotals(
        resolvedLines.map((l) => ({
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPercent: l.discountPercent,
          taxRate: l.taxRate,
        })),
        discountType,
        discountValue,
      );
      subtotal = calc.subtotal;
      discountTotal = calc.discountTotal;
      taxTotal = calc.taxTotal;
      total = calc.total;

      await tx.delete(schema.invoiceLines).where(eq(schema.invoiceLines.invoiceId, invoiceId));
      await tx.insert(schema.invoiceLines).values(
        resolvedLines.map((l, idx) => ({
          invoiceId,
          position: idx + 1,
          productId: l.productId,
          description: l.description,
          quantity: Number(l.quantity).toFixed(4),
          unitPrice: Number(l.unitPrice).toFixed(6),
          discountPercent: Number(l.discountPercent).toFixed(2),
          taxRateId: l.taxRateId,
          taxRateSnapshot: Number(l.taxRate).toFixed(4),
          lineSubtotal: calc.lines[idx].lineSubtotal,
          lineDiscount: calc.lines[idx].lineDiscount,
          lineTax: calc.lines[idx].lineTax,
          lineTotal: calc.lines[idx].lineTotal,
        })),
      );
    }

    const paymentTerms = input.paymentTerms ?? existing.paymentTerms;
    const issueDate = input.issueDate ?? existing.issueDate;
    const dueDate = computeDueDate(issueDate, paymentTerms);

    const [updated] = await tx
      .update(schema.invoices)
      .set({
        clientId: input.clientId ?? existing.clientId,
        issueDate,
        dueDate,
        paymentTerms,
        discountType,
        discountValue: Number(discountValue).toFixed(2),
        subtotal,
        discountTotal,
        taxTotal,
        total,
        notes: input.notes !== undefined ? sanitizePlainText(input.notes, 1000) || null : existing.notes,
        updatedAt: new Date(),
      })
      .where(eq(schema.invoices.id, invoiceId))
      .returning();

    await tx.insert(schema.auditLog).values({
      userId,
      action: 'invoice.draft_updated',
      entityType: 'invoice',
      entityId: String(invoiceId),
      details: { total: updated.total },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  });
}

export async function issueDraftInvoice(
  db: Db,
  invoiceId: number,
  userId: number,
  ipAddress?: string,
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.id, invoiceId))
      .limit(1);

    if (!existing) {
      throw new BillingError('Document not found', 404, 'INVOICE_NOT_FOUND');
    }
    if (existing.status !== 'draft') {
      throw new BillingError('Only draft documents can be issued', 409, 'ALREADY_ISSUED');
    }

    const lines = await tx
      .select()
      .from(schema.invoiceLines)
      .where(eq(schema.invoiceLines.invoiceId, invoiceId));

    if (lines.length === 0) {
      throw new BillingError('Cannot issue an empty document', 400, 'EMPTY_LINES');
    }

    const seqKey = existing.type === 'quote' ? 'quote' : existing.type === 'credit_note' ? 'credit_note' : existing.type === 'debit_note' ? 'debit_note' : 'invoice';
    const number = await allocateNextSequenceNumber(tx as unknown as Db, seqKey);
    const token = crypto.randomUUID();

    const [issued] = await tx
      .update(schema.invoices)
      .set({
        number,
        status: 'issued',
        verificationToken: token,
        issuedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.invoices.id, invoiceId))
      .returning();

    await tx.insert(schema.auditLog).values({
      userId,
      action: `${existing.type}.issued`,
      entityType: 'invoice',
      entityId: String(invoiceId),
      details: { number, total: issued.total },
      ipAddress: ipAddress ?? null,
    });

    return issued;
  });
}

export async function convertQuoteToInvoice(
  db: Db,
  quoteId: number,
  userId: number,
  ipAddress?: string,
) {
  return db.transaction(async (tx) => {
    const [quote] = await tx
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.id, quoteId))
      .limit(1);

    if (!quote) throw new BillingError('Quote not found', 404, 'QUOTE_NOT_FOUND');
    if (quote.type !== 'quote') throw new BillingError('Document is not a quote', 400, 'NOT_A_QUOTE');

    const quoteLines = await tx
      .select()
      .from(schema.invoiceLines)
      .where(eq(schema.invoiceLines.invoiceId, quoteId));

    const number = await allocateNextSequenceNumber(tx as unknown as Db, 'invoice');
    const now = new Date();
    const dueDate = computeDueDate(now, quote.paymentTerms);

    const [invoice] = await tx
      .insert(schema.invoices)
      .values({
        number,
        type: 'invoice',
        status: 'issued',
        clientId: quote.clientId,
        originalInvoiceId: quote.id,
        issueDate: now,
        dueDate,
        paymentTerms: quote.paymentTerms,
        currency: quote.currency,
        subtotal: quote.subtotal,
        discountType: quote.discountType,
        discountValue: quote.discountValue,
        discountTotal: quote.discountTotal,
        taxTotal: quote.taxTotal,
        retentionTotal: quote.retentionTotal,
        total: quote.total,
        amountPaid: '0.00',
        verificationToken: crypto.randomUUID(),
        notes: quote.notes,
        createdBy: userId,
        issuedAt: now,
      })
      .returning();

    if (quoteLines.length > 0) {
      await tx.insert(schema.invoiceLines).values(
        quoteLines.map((l) => ({
          invoiceId: invoice.id,
          position: l.position,
          productId: l.productId,
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPercent: l.discountPercent,
          taxRateId: l.taxRateId,
          taxRateSnapshot: l.taxRateSnapshot,
          lineSubtotal: l.lineSubtotal,
          lineDiscount: l.lineDiscount,
          lineTax: l.lineTax,
          lineTotal: l.lineTotal,
        })),
      );
    }

    await tx.insert(schema.auditLog).values({
      userId,
      action: 'quote.converted_to_invoice',
      entityType: 'invoice',
      entityId: String(invoice.id),
      details: { quoteId: quote.id, quoteNumber: quote.number, invoiceNumber: invoice.number },
      ipAddress: ipAddress ?? null,
    });

    return invoice;
  });
}

export async function recordPayment(
  db: Db,
  invoiceId: number,
  userId: number,
  input: {
    amount: number | string;
    method: 'transfer' | 'card' | 'cash' | 'paypal' | 'other';
    reference?: string | null;
    notes?: string | null;
    paidAt?: Date;
  },
  ipAddress?: string,
) {
  return db.transaction(async (tx) => {
    const [invoice] = await tx
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.id, invoiceId))
      .limit(1);

    if (!invoice) throw new BillingError('Invoice not found', 404, 'INVOICE_NOT_FOUND');
    if (invoice.type !== 'invoice' && invoice.type !== 'debit_note') {
      throw new BillingError('Payments can only be recorded on invoices or debit notes', 400, 'INVALID_DOCUMENT_TYPE');
    }
    if (invoice.status === 'draft' || invoice.status === 'void' || invoice.status === 'paid') {
      throw new BillingError(`Cannot record payment for invoice in status '${invoice.status}'`, 409, 'INVALID_STATUS');
    }

    const amountStr = Number(input.amount).toFixed(2);
    if (compareAmounts(amountStr, '0') <= 0) {
      throw new BillingError('Payment amount must be greater than zero', 400, 'INVALID_AMOUNT');
    }

    const balanceDue = calculateBalanceDue(invoice.total, invoice.amountPaid);
    if (compareAmounts(amountStr, balanceDue) > 0) {
      throw new BillingError(`Payment exceeds remaining balance (${balanceDue})`, 400, 'EXCEEDS_BALANCE');
    }

    const receiptNumber = await allocateNextSequenceNumber(tx as unknown as Db, 'payment');
    const newPaid = addAmounts(invoice.amountPaid, amountStr);
    const newBalance = calculateBalanceDue(invoice.total, newPaid);
    const newStatus = compareAmounts(newBalance, '0') === 0 ? 'paid' : 'partially_paid';

    const [payment] = await tx
      .insert(schema.payments)
      .values({
        receiptNumber,
        invoiceId,
        amount: amountStr,
        method: input.method,
        paidAt: input.paidAt ?? new Date(),
        reference: sanitizePlainText(input.reference, 120) || null,
        notes: sanitizePlainText(input.notes, 500) || null,
        createdBy: userId,
      })
      .returning();

    const [updatedInvoice] = await tx
      .update(schema.invoices)
      .set({
        amountPaid: newPaid,
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(eq(schema.invoices.id, invoiceId))
      .returning();

    await tx.insert(schema.auditLog).values({
      userId,
      action: 'payment.recorded',
      entityType: 'payment',
      entityId: String(payment.id),
      details: {
        receiptNumber,
        invoiceId,
        invoiceNumber: invoice.number,
        amount: amountStr,
        newStatus,
      },
      ipAddress: ipAddress ?? null,
    });

    return { payment, invoice: updatedInvoice };
  });
}

export async function createCreditOrDebitNote(
  db: Db,
  originalInvoiceId: number,
  userId: number,
  type: 'credit_note' | 'debit_note',
  reason: string,
  ipAddress?: string,
) {
  return db.transaction(async (tx) => {
    const [original] = await tx
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.id, originalInvoiceId))
      .limit(1);

    if (!original) throw new BillingError('Original invoice not found', 404, 'INVOICE_NOT_FOUND');
    if (original.type !== 'invoice') {
      throw new BillingError('Credit/debit notes can only reference an invoice', 400, 'NOT_AN_INVOICE');
    }
    if (original.status === 'draft' || original.status === 'void') {
      throw new BillingError(`Cannot create note for invoice in status '${original.status}'`, 409, 'INVALID_STATUS');
    }

    const originalLines = await tx
      .select()
      .from(schema.invoiceLines)
      .where(eq(schema.invoiceLines.invoiceId, originalInvoiceId));

    const number = await allocateNextSequenceNumber(tx as unknown as Db, type);
    const now = new Date();

    const [noteDoc] = await tx
      .insert(schema.invoices)
      .values({
        number,
        type,
        status: 'issued',
        clientId: original.clientId,
        originalInvoiceId: original.id,
        issueDate: now,
        dueDate: now,
        paymentTerms: 'cash',
        currency: original.currency,
        subtotal: original.subtotal,
        discountType: original.discountType,
        discountValue: original.discountValue,
        discountTotal: original.discountTotal,
        taxTotal: original.taxTotal,
        retentionTotal: original.retentionTotal,
        total: original.total,
        amountPaid: type === 'credit_note' ? original.total : '0.00',
        verificationToken: crypto.randomUUID(),
        notes: sanitizePlainText(reason, 1000) || `Referencia: ${original.number}`,
        createdBy: userId,
        issuedAt: now,
      })
      .returning();

    if (originalLines.length > 0) {
      await tx.insert(schema.invoiceLines).values(
        originalLines.map((l) => ({
          invoiceId: noteDoc.id,
          position: l.position,
          productId: l.productId,
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPercent: l.discountPercent,
          taxRateId: l.taxRateId,
          taxRateSnapshot: l.taxRateSnapshot,
          lineSubtotal: l.lineSubtotal,
          lineDiscount: l.lineDiscount,
          lineTax: l.lineTax,
          lineTotal: l.lineTotal,
        })),
      );
    }

    if (type === 'credit_note') {
      await tx
        .update(schema.invoices)
        .set({ status: 'void', updatedAt: now })
        .where(eq(schema.invoices.id, original.id));
    }

    await tx.insert(schema.auditLog).values({
      userId,
      action: `${type}.issued`,
      entityType: 'invoice',
      entityId: String(noteDoc.id),
      details: {
        number: noteDoc.number,
        originalInvoiceId: original.id,
        originalNumber: original.number,
        reason: sanitizePlainText(reason, 300),
      },
      ipAddress: ipAddress ?? null,
    });

    return noteDoc;
  });
}

export async function getDashboardMetrics(db: Db, clientIdFilter?: number | null) {
  const allInvoices = await db
    .select({
      id: schema.invoices.id,
      number: schema.invoices.number,
      type: schema.invoices.type,
      status: schema.invoices.status,
      clientId: schema.invoices.clientId,
      clientName: schema.clients.name,
      issueDate: schema.invoices.issueDate,
      dueDate: schema.invoices.dueDate,
      total: schema.invoices.total,
      taxTotal: schema.invoices.taxTotal,
      amountPaid: schema.invoices.amountPaid,
      currency: schema.invoices.currency,
    })
    .from(schema.invoices)
    .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
    .where(clientIdFilter ? eq(schema.invoices.clientId, clientIdFilter) : undefined)
    .orderBy(desc(schema.invoices.issueDate));

  const now = new Date();
  let totalInvoiced = 0;
  let totalCollected = 0;
  let totalTaxes = 0;
  let overdueAmount = 0;

  const statusCounts: Record<string, number> = {
    draft: 0,
    issued: 0,
    partially_paid: 0,
    paid: 0,
    overdue: 0,
    void: 0,
  };

  const aging = {
    current: 0,
    days1_30: 0,
    days31_60: 0,
    days61_90: 0,
    days90Plus: 0,
  };

  const clientTotals = new Map<number, { clientId: number; name: string; total: number; count: number }>();

  for (const inv of allInvoices) {
    if (inv.type !== 'invoice') continue;
    statusCounts[inv.status] = (statusCounts[inv.status] ?? 0) + 1;

    if (inv.status === 'draft' || inv.status === 'void') continue;

    const total = Number(inv.total);
    const paid = Number(inv.amountPaid);
    const tax = Number(inv.taxTotal);
    const pending = Math.max(0, total - paid);

    totalInvoiced += total;
    totalCollected += paid;
    totalTaxes += tax;

    const prev = clientTotals.get(inv.clientId) ?? {
      clientId: inv.clientId,
      name: inv.clientName,
      total: 0,
      count: 0,
    };
    prev.total += total;
    prev.count += 1;
    clientTotals.set(inv.clientId, prev);

    if (pending > 0 && inv.dueDate) {
      const diffDays = Math.floor((now.getTime() - new Date(inv.dueDate).getTime()) / 86400_000);
      if (diffDays <= 0) {
        aging.current += pending;
      } else {
        overdueAmount += pending;
        if (diffDays <= 30) aging.days1_30 += pending;
        else if (diffDays <= 60) aging.days31_60 += pending;
        else if (diffDays <= 90) aging.days61_90 += pending;
        else aging.days90Plus += pending;
      }
    }
  }

  const topClients = Array.from(clientTotals.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  return {
    summary: {
      totalInvoiced: totalInvoiced.toFixed(2),
      totalCollected: totalCollected.toFixed(2),
      pendingBalance: Math.max(0, totalInvoiced - totalCollected).toFixed(2),
      overdueAmount: overdueAmount.toFixed(2),
      totalTaxes: totalTaxes.toFixed(2),
    },
    statusCounts,
    aging: {
      current: aging.current.toFixed(2),
      days1_30: aging.days1_30.toFixed(2),
      days31_60: aging.days31_60.toFixed(2),
      days61_90: aging.days61_90.toFixed(2),
      days90Plus: aging.days90Plus.toFixed(2),
    },
    topClients,
    recentInvoices: allInvoices.slice(0, 8),
  };
}
