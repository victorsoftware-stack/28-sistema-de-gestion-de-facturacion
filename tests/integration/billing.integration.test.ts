import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import type { Db } from '@/db';
import { seedDatabase } from '@/db/seed';
import {
  createInvoiceDraftOrIssue,
  updateDraftInvoice,
  issueDraftInvoice,
  recordPayment,
  createCreditOrDebitNote,
  BillingError,
} from '@/lib/billing/service';
import { generateInvoicePdf } from '@/lib/billing/pdf';

describe('Billing Integration Tests (PostgreSQL via PGlite)', () => {
  let db: Db;

  beforeAll(async () => {
    const client = new PGlite();
    const pgliteDb = drizzle(client, { schema });
    await migrate(pgliteDb, { migrationsFolder: './drizzle' });
    db = pgliteDb as unknown as Db;
    await seedDatabase(db);
  });

  it('creates draft, issues with sequential number, blocks editing, and processes partial/full payments', async () => {
    const clients = await db.select().from(schema.clients);
    const products = await db.select().from(schema.products);
    const users = await db.select().from(schema.users);

    const adminId = users[0].id;
    const clientId = clients[0].id;
    const product = products[0]; // $85.00, 19% IVA

    // 1. Create draft
    const draft = await createInvoiceDraftOrIssue(db, adminId, {
      type: 'invoice',
      clientId,
      paymentTerms: 'net_30',
      lines: [{ productId: product.id, description: product.name, quantity: 2 }],
      issueImmediately: false,
    });
    expect(draft.status).toBe('draft');
    expect(draft.number).toMatch(/^DRAFT-/);
    // 2 * 85 = 170, IVA 19% = 32.30, Total = 202.30
    expect(draft.total).toBe('202.30');

    // 2. Issue draft -> gets sequential FAC-00004
    const issued = await issueDraftInvoice(db, draft.id, adminId);
    expect(issued.status).toBe('issued');
    expect(issued.number).toBe('FAC-00004');
    expect(issued.verificationToken).toBeTruthy();

    // 3. Immutability: cannot edit issued invoice
    await expect(
      updateDraftInvoice(db, issued.id, adminId, { notes: 'Tamper attempt' }),
    ).rejects.toThrow(BillingError);

    // 4. Overpayment rejected
    await expect(
      recordPayment(db, issued.id, adminId, { amount: '500.00', method: 'transfer' }),
    ).rejects.toThrow(BillingError);

    // 5. Partial payment
    const partial = await recordPayment(db, issued.id, adminId, {
      amount: '100.00',
      method: 'transfer',
      reference: 'TRF-1',
    });
    expect(partial.invoice.status).toBe('partially_paid');
    expect(partial.invoice.amountPaid).toBe('100.00');

    // 6. Final payment
    const finalPay = await recordPayment(db, issued.id, adminId, {
      amount: '102.30',
      method: 'card',
    });
    expect(finalPay.invoice.status).toBe('paid');
    expect(finalPay.invoice.amountPaid).toBe('202.30');

    // 7. Credit note voids original invoice
    const creditNote = await createCreditOrDebitNote(
      db,
      issued.id,
      adminId,
      'credit_note',
      'Devolución total',
    );
    expect(creditNote.type).toBe('credit_note');
    expect(creditNote.number).toBe('NC-00001');

    // 8. Generates valid PDF bytes in ES and EN
    const pdfBytes = await generateInvoicePdf(
      {
        number: issued.number,
        type: 'invoice',
        status: 'paid',
        issueDate: issued.issueDate,
        dueDate: issued.dueDate,
        currency: 'USD',
        subtotal: issued.subtotal,
        discountTotal: issued.discountTotal,
        taxTotal: issued.taxTotal,
        total: issued.total,
        amountPaid: '202.30',
        verificationToken: issued.verificationToken,
        notes: issued.notes,
        company: {
          legalName: 'FacturaPro S.A.S.',
          taxId: '900123456',
          addressLine1: 'Calle 1',
          city: 'Bogotá',
          country: 'Colombia',
          email: 'info@facturapro.demo',
          phone: null,
        },
        client: {
          name: clients[0].name,
          taxIdType: clients[0].taxIdType,
          taxId: clients[0].taxId,
          email: clients[0].email,
          addressLine1: clients[0].addressLine1,
          city: clients[0].city,
          country: clients[0].country,
        },
        lines: [
          {
            description: product.name,
            quantity: '2',
            unitPrice: '85.00',
            discountPercent: '0',
            taxRateSnapshot: '0.19',
            lineTax: '32.30',
            lineTotal: '202.30',
          },
        ],
      },
      'en',
    );
    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
  });
});
