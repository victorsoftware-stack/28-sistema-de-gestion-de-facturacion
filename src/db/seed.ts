import { hashSync } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { createDb, type Db } from './index';
import * as schema from './schema';
import { calculateInvoiceTotals } from '../lib/billing/calculator';
import crypto from 'node:crypto';

/**
 * Siembra datos realistas de facturación de forma idempotente.
 * Puede ejecutarse contra Neon (`npm run db:seed`) o contra PGlite en tests.
 */
export async function seedDatabase(db: Db) {
  // 1. Configuración de empresa
  const existingCompany = await db.select().from(schema.companySettings).limit(1);
  if (existingCompany.length === 0) {
    await db.insert(schema.companySettings).values({
      id: 1,
      legalName: 'FacturaPro Soluciones S.A.S.',
      tradeName: 'FacturaPro',
      taxId: '900.123.456-7',
      addressLine1: 'Av. El Dorado # 68C-61, Of. 402',
      city: 'Bogotá D.C.',
      postalCode: '111071',
      country: 'Colombia',
      email: 'facturacion@facturapro.demo',
      phone: '+57 601 555 0190',
      website: 'https://facturapro.demo',
      currency: 'USD',
      invoicePrefix: 'FAC',
      quotePrefix: 'COT',
      creditNotePrefix: 'NC',
      debitNotePrefix: 'ND',
      defaultInvoiceNotes: 'Gracias por su confianza. Consignar a cuenta corriente empresarial.',
    });
  }

  // 2. Secuencias de numeración transaccional
  const sequences = [
    { key: 'invoice', prefix: 'FAC', lastNumber: 3, padding: 5 },
    { key: 'quote', prefix: 'COT', lastNumber: 1, padding: 5 },
    { key: 'credit_note', prefix: 'NC', lastNumber: 0, padding: 5 },
    { key: 'debit_note', prefix: 'ND', lastNumber: 0, padding: 5 },
    { key: 'payment', prefix: 'REC', lastNumber: 2, padding: 5 },
  ];
  for (const seq of sequences) {
    const found = await db
      .select()
      .from(schema.numberingSequences)
      .where(eq(schema.numberingSequences.key, seq.key))
      .limit(1);
    if (found.length === 0) {
      await db.insert(schema.numberingSequences).values(seq);
    }
  }

  // 3. Clientes
  let clients = await db.select().from(schema.clients);
  if (clients.length === 0) {
    clients = await db
      .insert(schema.clients)
      .values([
        {
          taxIdType: 'NIT',
          taxId: '800.456.789-1',
          personType: 'legal',
          name: 'Distribuciones Gamma S.A.',
          email: 'cuentas@gamma.example',
          phone: '+57 604 555 1110',
          addressLine1: 'Calle 10 # 43E-25',
          city: 'Medellín',
          postalCode: '050021',
          country: 'Colombia',
        },
        {
          taxIdType: 'NIT',
          taxId: '901.222.333-4',
          personType: 'legal',
          name: 'Consultora Beta Ltda.',
          email: 'facturacion@beta.example',
          phone: '+57 601 222 3344',
          addressLine1: 'Cra 7 # 71-21',
          city: 'Bogotá D.C.',
          postalCode: '110231',
          country: 'Colombia',
        },
        {
          taxIdType: 'VAT',
          taxId: 'ESB55566677',
          personType: 'legal',
          name: 'Industrias Delta S.L.',
          email: 'admin@delta.example',
          phone: '+34 912 345 678',
          addressLine1: 'Paseo de la Castellana 100',
          city: 'Madrid',
          postalCode: '28046',
          country: 'España',
        },
        {
          taxIdType: 'DNI',
          taxId: '79.888.999',
          personType: 'natural',
          name: 'Laura Mendoza (Servicios Profesionales)',
          email: 'laura.mendoza@example.com',
          phone: '+57 310 555 9876',
          addressLine1: 'Av. 6N # 24-15',
          city: 'Cali',
          postalCode: '760046',
          country: 'Colombia',
        },
      ])
      .returning();
  }

  // 4. Usuarios (4 roles RBAC)
  const existingUsers = await db.select().from(schema.users).limit(1);
  let adminUserId: number;
  if (existingUsers.length === 0) {
    const passwordHash = hashSync('DemoPass123!', 10);
    const insertedUsers = await db
      .insert(schema.users)
      .values([
        {
          email: 'admin@facturapro.demo',
          passwordHash,
          role: 'admin',
          name: 'Sofía Vargas (Admin)',
        },
        {
          email: 'facturador@facturapro.demo',
          passwordHash,
          role: 'billing',
          name: 'Carlos Ruiz (Facturador)',
        },
        {
          email: 'contador@facturapro.demo',
          passwordHash,
          role: 'accountant',
          name: 'Elena Gómez (Contadora)',
        },
        {
          email: 'cliente@facturapro.demo',
          passwordHash,
          role: 'client',
          name: 'Portal Distribuciones Gamma',
          clientId: clients[0].id,
        },
      ])
      .returning();
    adminUserId = insertedUsers[0].id;
  } else {
    adminUserId = existingUsers[0].id;
  }

  // 5. Tarifas impositivas
  let taxRates = await db.select().from(schema.taxRates);
  if (taxRates.length === 0) {
    taxRates = await db
      .insert(schema.taxRates)
      .values([
        { code: 'IVA-19', name: 'IVA General 19%', type: 'iva', rate: '0.1900', active: true },
        { code: 'IVA-5', name: 'IVA Reducido 5%', type: 'iva', rate: '0.0500', active: true },
        { code: 'IVA-0', name: 'Exento 0%', type: 'exempt', rate: '0.0000', active: true },
        { code: 'EXCL', name: 'Excluido de IVA', type: 'excluded', rate: '0.0000', active: true },
      ])
      .returning();
  }

  const iva19 = taxRates.find((t) => t.code === 'IVA-19') ?? taxRates[0];
  const iva5 = taxRates.find((t) => t.code === 'IVA-5') ?? taxRates[0];
  const iva0 = taxRates.find((t) => t.code === 'IVA-0') ?? taxRates[0];

  // 6. Productos y servicios
  let products = await db.select().from(schema.products);
  if (products.length === 0) {
    products = await db
      .insert(schema.products)
      .values([
        {
          sku: 'SVC-DEV',
          name: 'Desarrollo de Software Senior (Hora)',
          description: 'Ingeniería full-stack, arquitectura y pruebas automatizadas',
          unitOfMeasure: 'hour',
          unitPrice: '85.000000',
          taxRateId: iva19.id,
          active: true,
        },
        {
          sku: 'SVC-CON',
          name: 'Consultoría Tributaria & Cloud',
          description: 'Sesión especializada de optimización financiera y cloud',
          unitOfMeasure: 'service',
          unitPrice: '320.000000',
          taxRateId: iva19.id,
          active: true,
        },
        {
          sku: 'LIC-PRO',
          name: 'Licencia Anual ERP FacturaPro',
          description: 'Suscripción empresarial anual multiusuario',
          unitOfMeasure: 'unit',
          unitPrice: '1200.000000',
          taxRateId: iva19.id,
          active: true,
        },
        {
          sku: 'SVC-SOP',
          name: 'Soporte Técnico Prioritario 24/7 (Mes)',
          description: 'Acuerdo de nivel de servicio SLA 99.9%',
          unitOfMeasure: 'month',
          unitPrice: '250.000000',
          taxRateId: iva5.id,
          active: true,
        },
        {
          sku: 'CAP-001',
          name: 'Capacitación Contable Certificada',
          description: 'Programa educativo exento de IVA',
          unitOfMeasure: 'service',
          unitPrice: '450.000000',
          taxRateId: iva0.id,
          active: true,
        },
      ])
      .returning();
  }

  // 7. Facturas y cotización de ejemplo
  const existingInvoices = await db.select().from(schema.invoices).limit(1);
  if (existingInvoices.length === 0) {
    const now = new Date();
    const daysAgo = (d: number) => new Date(now.getTime() - d * 86400_000);
    const daysFromNow = (d: number) => new Date(now.getTime() + d * 86400_000);

    // Factura 1: Pagada (Gamma)
    const calc1 = calculateInvoiceTotals(
      [
        { quantity: '10', unitPrice: '85.00', discountPercent: '0', taxRate: '0.19' },
        { quantity: '1', unitPrice: '1200.00', discountPercent: '10', taxRate: '0.19' },
      ],
      'none',
      '0',
    );
    const [inv1] = await db
      .insert(schema.invoices)
      .values({
        number: 'FAC-00001',
        type: 'invoice',
        status: 'paid',
        clientId: clients[0].id,
        issueDate: daysAgo(25),
        dueDate: daysFromNow(5),
        paymentTerms: 'net_30',
        currency: 'USD',
        subtotal: calc1.subtotal,
        discountType: 'none',
        discountValue: '0',
        discountTotal: calc1.discountTotal,
        taxTotal: calc1.taxTotal,
        retentionTotal: '0',
        total: calc1.total,
        amountPaid: calc1.total,
        verificationToken: crypto.randomUUID(),
        notes: 'Implementación Q4 aprobada.',
        createdBy: adminUserId,
        issuedAt: daysAgo(25),
      })
      .returning();

    await db.insert(schema.invoiceLines).values([
      {
        invoiceId: inv1.id,
        position: 1,
        productId: products[0].id,
        description: products[0].name,
        quantity: '10.0000',
        unitPrice: '85.000000',
        discountPercent: '0.00',
        taxRateId: iva19.id,
        taxRateSnapshot: '0.1900',
        lineSubtotal: calc1.lines[0].lineSubtotal,
        lineDiscount: calc1.lines[0].lineDiscount,
        lineTax: calc1.lines[0].lineTax,
        lineTotal: calc1.lines[0].lineTotal,
      },
      {
        invoiceId: inv1.id,
        position: 2,
        productId: products[2].id,
        description: products[2].name,
        quantity: '1.0000',
        unitPrice: '1200.000000',
        discountPercent: '10.00',
        taxRateId: iva19.id,
        taxRateSnapshot: '0.1900',
        lineSubtotal: calc1.lines[1].lineSubtotal,
        lineDiscount: calc1.lines[1].lineDiscount,
        lineTax: calc1.lines[1].lineTax,
        lineTotal: calc1.lines[1].lineTotal,
      },
    ]);

    await db.insert(schema.payments).values({
      receiptNumber: 'REC-00001',
      invoiceId: inv1.id,
      amount: calc1.total,
      method: 'transfer',
      paidAt: daysAgo(20),
      reference: 'TRF-884210',
      notes: 'Pago total recibido',
      createdBy: adminUserId,
    });

    // Factura 2: Pago parcial (Gamma)
    const calc2 = calculateInvoiceTotals(
      [{ quantity: '4', unitPrice: '320.00', discountPercent: '0', taxRate: '0.19' }],
      'none',
      '0',
    );
    const [inv2] = await db
      .insert(schema.invoices)
      .values({
        number: 'FAC-00002',
        type: 'invoice',
        status: 'partially_paid',
        clientId: clients[0].id,
        issueDate: daysAgo(10),
        dueDate: daysFromNow(20),
        paymentTerms: 'net_30',
        currency: 'USD',
        subtotal: calc2.subtotal,
        discountType: 'none',
        discountValue: '0',
        discountTotal: calc2.discountTotal,
        taxTotal: calc2.taxTotal,
        retentionTotal: '0',
        total: calc2.total,
        amountPaid: '600.00',
        verificationToken: crypto.randomUUID(),
        notes: 'Abono inicial del 40%.',
        createdBy: adminUserId,
        issuedAt: daysAgo(10),
      })
      .returning();

    await db.insert(schema.invoiceLines).values({
      invoiceId: inv2.id,
      position: 1,
      productId: products[1].id,
      description: products[1].name,
      quantity: '4.0000',
      unitPrice: '320.000000',
      discountPercent: '0.00',
      taxRateId: iva19.id,
      taxRateSnapshot: '0.1900',
      lineSubtotal: calc2.lines[0].lineSubtotal,
      lineDiscount: calc2.lines[0].lineDiscount,
      lineTax: calc2.lines[0].lineTax,
      lineTotal: calc2.lines[0].lineTotal,
    });

    await db.insert(schema.payments).values({
      receiptNumber: 'REC-00002',
      invoiceId: inv2.id,
      amount: '600.00',
      method: 'card',
      paidAt: daysAgo(8),
      reference: 'POS-99102',
      notes: 'Primer abono',
      createdBy: adminUserId,
    });

    // Factura 3: Vencida (Consultora Beta)
    const calc3 = calculateInvoiceTotals(
      [{ quantity: '3', unitPrice: '250.00', discountPercent: '0', taxRate: '0.05' }],
      'none',
      '0',
    );
    const [inv3] = await db
      .insert(schema.invoices)
      .values({
        number: 'FAC-00003',
        type: 'invoice',
        status: 'overdue',
        clientId: clients[1].id,
        issueDate: daysAgo(45),
        dueDate: daysAgo(15),
        paymentTerms: 'net_30',
        currency: 'USD',
        subtotal: calc3.subtotal,
        discountType: 'none',
        discountValue: '0',
        discountTotal: calc3.discountTotal,
        taxTotal: calc3.taxTotal,
        retentionTotal: '0',
        total: calc3.total,
        amountPaid: '0.00',
        verificationToken: crypto.randomUUID(),
        notes: 'Pendiente de cobro.',
        createdBy: adminUserId,
        issuedAt: daysAgo(45),
      })
      .returning();

    await db.insert(schema.invoiceLines).values({
      invoiceId: inv3.id,
      position: 1,
      productId: products[3].id,
      description: products[3].name,
      quantity: '3.0000',
      unitPrice: '250.000000',
      discountPercent: '0.00',
      taxRateId: iva5.id,
      taxRateSnapshot: '0.0500',
      lineSubtotal: calc3.lines[0].lineSubtotal,
      lineDiscount: calc3.lines[0].lineDiscount,
      lineTax: calc3.lines[0].lineTax,
      lineTotal: calc3.lines[0].lineTotal,
    });

    // Cotización 1 (Industrias Delta)
    const calc4 = calculateInvoiceTotals(
      [{ quantity: '2', unitPrice: '450.00', discountPercent: '0', taxRate: '0.00' }],
      'none',
      '0',
    );
    const [quote1] = await db
      .insert(schema.invoices)
      .values({
        number: 'COT-00001',
        type: 'quote',
        status: 'issued',
        clientId: clients[2].id,
        issueDate: daysAgo(3),
        dueDate: daysFromNow(27),
        paymentTerms: 'net_30',
        currency: 'USD',
        subtotal: calc4.subtotal,
        discountType: 'none',
        discountValue: '0',
        discountTotal: calc4.discountTotal,
        taxTotal: calc4.taxTotal,
        retentionTotal: '0',
        total: calc4.total,
        amountPaid: '0.00',
        verificationToken: crypto.randomUUID(),
        notes: 'Propuesta comercial válida por 30 días.',
        createdBy: adminUserId,
        issuedAt: daysAgo(3),
      })
      .returning();

    await db.insert(schema.invoiceLines).values({
      invoiceId: quote1.id,
      position: 1,
      productId: products[4].id,
      description: products[4].name,
      quantity: '2.0000',
      unitPrice: '450.000000',
      discountPercent: '0.00',
      taxRateId: iva0.id,
      taxRateSnapshot: '0.0000',
      lineSubtotal: calc4.lines[0].lineSubtotal,
      lineDiscount: calc4.lines[0].lineDiscount,
      lineTax: calc4.lines[0].lineTax,
      lineTotal: calc4.lines[0].lineTotal,
    });

    await db.insert(schema.auditLog).values({
      userId: adminUserId,
      action: 'seed.initialized',
      entityType: 'system',
      entityId: '1',
      details: { message: 'Datos iniciales sembrados correctamente' },
    });
  }
}

async function main() {
  const { db, sql } = createDb(process.env.DIRECT_URL ?? process.env.DATABASE_URL);
  try {
    console.log('Sembrando datos en PostgreSQL...');
    await seedDatabase(db);
    console.log('Seed completado. Usuarios demo (clave: DemoPass123!):');
    console.log('  - admin@facturapro.demo (admin)');
    console.log('  - facturador@facturapro.demo (billing)');
    console.log('  - contador@facturapro.demo (accountant)');
    console.log('  - cliente@facturapro.demo (client)');
  } finally {
    await sql.end({ timeout: 5 });
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('seed.ts') || process.argv[1].endsWith('seed.js'));

if (isDirectRun) {
  main().catch((err) => {
    console.error('Error en seed:', err);
    process.exit(1);
  });
}
