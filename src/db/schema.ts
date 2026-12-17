import { sql } from 'drizzle-orm';
import {
  pgTable,
  serial,
  text,
  timestamp,
  numeric,
  boolean,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
  integer,
} from 'drizzle-orm/pg-core';

// ---------- Enums ----------
export const userRoleEnum = pgEnum('user_role', [
  'admin',
  'billing',
  'accountant',
  'client',
]);

export const invoiceTypeEnum = pgEnum('invoice_type', [
  'invoice',
  'quote',
  'credit_note',
  'debit_note',
]);

export const invoiceStatusEnum = pgEnum('invoice_status', [
  'draft',
  'issued',
  'partially_paid',
  'paid',
  'overdue',
  'void',
]);

export const paymentMethodEnum = pgEnum('payment_method', [
  'transfer',
  'card',
  'cash',
  'paypal',
  'other',
]);

export const paymentTermsEnum = pgEnum('payment_terms', [
  'cash',
  'net_15',
  'net_30',
  'net_60',
]);

export const discountTypeEnum = pgEnum('discount_type', [
  'none',
  'percentage',
  'fixed',
]);

export const taxTypeEnum = pgEnum('tax_type', [
  'iva',
  'exempt',
  'excluded',
  'retention',
]);

// ---------- Tables ----------

export const clients = pgTable(
  'clients',
  {
    id: serial('id').primaryKey(),
    taxIdType: text('tax_id_type').notNull().default('NIT'),
    taxId: text('tax_id').notNull(),
    personType: text('person_type').notNull().default('legal'), // 'legal' | 'natural'
    name: text('name').notNull(),
    email: text('email'),
    phone: text('phone'),
    addressLine1: text('address_line_1'),
    addressLine2: text('address_line_2'),
    city: text('city'),
    postalCode: text('postal_code'),
    country: text('country'),
    notes: text('notes'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('clients_tax_id_idx').on(t.taxId),
    uniqueIndex('clients_tax_id_active_idx').on(t.taxId).where(sql`${t.active} = true`),
  ],
);

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    name: text('name').notNull(),
    role: userRoleEnum('role').notNull(),
    /** Vincula al usuario con rol 'client' a su registro fiscal (anti-IDOR) */
    clientId: integer('client_id').references(() => clients.id),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_idx').on(t.email)],
);

export const companySettings = pgTable('company_settings', {
  id: integer('id').primaryKey().default(1),
  legalName: text('legal_name').notNull(),
  tradeName: text('trade_name'),
  taxId: text('tax_id').notNull(),
  addressLine1: text('address_line_1').notNull(),
  addressLine2: text('address_line_2'),
  city: text('city').notNull(),
  postalCode: text('postal_code').notNull(),
  country: text('country').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  website: text('website'),
  currency: text('currency').notNull().default('USD'),
  invoicePrefix: text('invoice_prefix').notNull().default('FAC'),
  quotePrefix: text('quote_prefix').notNull().default('COT'),
  creditNotePrefix: text('credit_note_prefix').notNull().default('NC'),
  debitNotePrefix: text('debit_note_prefix').notNull().default('ND'),
  defaultInvoiceNotes: text('default_invoice_notes'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Secuencias de numeración transaccional. Cada emisión de documento
 * incrementa `last_number` dentro de una transacción con bloqueo de fila,
 * garantizando numeración consecutiva sin colisiones ni huecos.
 */
export const numberingSequences = pgTable('numbering_sequences', {
  key: text('key').primaryKey(), // 'invoice' | 'quote' | 'credit_note' | 'debit_note' | 'payment'
  prefix: text('prefix').notNull(),
  lastNumber: integer('last_number').notNull().default(0),
  padding: integer('padding').notNull().default(5),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const taxRates = pgTable(
  'tax_rates',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    type: taxTypeEnum('type').notNull().default('iva'),
    /** Tasa decimal almacenada como NUMERIC(7,4), p.ej. 0.1900 = 19% */
    rate: numeric('rate', { precision: 7, scale: 4 }).notNull(),
    active: boolean('active').notNull().default(true),
  },
  (t) => [uniqueIndex('tax_rates_code_idx').on(t.code)],
);

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    sku: text('sku').notNull().unique(),
    name: text('name').notNull(),
    description: text('description'),
    unitOfMeasure: text('unit_of_measure').notNull().default('unit'),
    /** Precio unitario base (sin impuestos) NUMERIC(18,6) */
    unitPrice: numeric('unit_price', { precision: 18, scale: 6 }).notNull(),
    taxRateId: integer('tax_rate_id').references(() => taxRates.id),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('products_sku_idx').on(t.sku)],
);

export const invoices = pgTable(
  'invoices',
  {
    id: serial('id').primaryKey(),
    number: text('number').notNull(),
    type: invoiceTypeEnum('type').notNull().default('invoice'),
    status: invoiceStatusEnum('status').notNull().default('draft'),
    clientId: integer('client_id')
      .notNull()
      .references(() => clients.id),
    /** Para notas de crédito/débito o cotización convertida: documento origen */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    originalInvoiceId: integer('original_invoice_id').references((): any => invoices.id),
    issueDate: timestamp('issue_date', { withTimezone: true }).notNull(),
    dueDate: timestamp('due_date', { withTimezone: true }),
    paymentTerms: paymentTermsEnum('payment_terms').notNull().default('net_30'),
    currency: text('currency').notNull().default('USD'),
    subtotal: numeric('subtotal', { precision: 18, scale: 2 }).notNull().default('0'),
    discountType: discountTypeEnum('discount_type').notNull().default('none'),
    discountValue: numeric('discount_value', { precision: 18, scale: 2 }).notNull().default('0'),
    discountTotal: numeric('discount_total', { precision: 18, scale: 2 }).notNull().default('0'),
    taxTotal: numeric('tax_total', { precision: 18, scale: 2 }).notNull().default('0'),
    retentionTotal: numeric('retention_total', { precision: 18, scale: 2 }).notNull().default('0'),
    total: numeric('total', { precision: 18, scale: 2 }).notNull().default('0'),
    amountPaid: numeric('amount_paid', { precision: 18, scale: 2 }).notNull().default('0'),
    verificationToken: text('verification_token').unique(),
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('invoices_number_idx').on(t.number),
    index('invoices_client_idx').on(t.clientId),
    index('invoices_status_idx').on(t.status),
    index('invoices_issue_date_idx').on(t.issueDate),
    index('invoices_type_idx').on(t.type),
    index('invoices_due_date_idx').on(t.dueDate),
  ],
);

/**
 * Líneas de factura: snapshots inmutables. `description`, `unitPrice`,
 * `taxRateId`, `taxRateSnapshot` y `lineTotal` se congelan al emitir;
 * nunca se recalculan desde el catálogo.
 */
export const invoiceLines = pgTable(
  'invoice_lines',
  {
    id: serial('id').primaryKey(),
    invoiceId: integer('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    productId: integer('product_id').references(() => products.id),
    description: text('description').notNull(),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 6 }).notNull(),
    discountPercent: numeric('discount_percent', { precision: 5, scale: 2 }).notNull().default('0'),
    taxRateId: integer('tax_rate_id').references(() => taxRates.id),
    taxRateSnapshot: numeric('tax_rate_snapshot', { precision: 7, scale: 4 }).notNull().default('0'),
    /** snapshots calculados en servidor */
    lineSubtotal: numeric('line_subtotal', { precision: 18, scale: 2 }).notNull(),
    lineDiscount: numeric('line_discount', { precision: 18, scale: 2 }).notNull().default('0'),
    lineTax: numeric('line_tax', { precision: 18, scale: 2 }).notNull(),
    lineTotal: numeric('line_total', { precision: 18, scale: 2 }).notNull(),
  },
  (t) => [index('invoice_lines_invoice_idx').on(t.invoiceId)],
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    receiptNumber: text('receipt_number').notNull(),
    invoiceId: integer('invoice_id')
      .notNull()
      .references(() => invoices.id),
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
    method: paymentMethodEnum('method').notNull().default('transfer'),
    paidAt: timestamp('paid_at', { withTimezone: true }).notNull().defaultNow(),
    reference: text('reference'),
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('payments_invoice_idx').on(t.invoiceId),
    uniqueIndex('payments_receipt_idx').on(t.receiptNumber),
  ],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id),
    action: text('action').notNull(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    details: jsonb('details'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('audit_log_user_idx').on(t.userId), index('audit_log_created_idx').on(t.createdAt)],
);

// ---------- Types ----------
export type User = typeof users.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Product = typeof products.$inferSelect;
export type TaxRate = typeof taxRates.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceLine = typeof invoiceLines.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type CompanySettings = typeof companySettings.$inferSelect;
export type AuditLogEntry = typeof auditLog.$inferSelect;
