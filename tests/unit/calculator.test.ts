import { describe, it, expect } from 'vitest';
import {
  calculateInvoiceTotals,
  calculateBalanceDue,
  computeDueDate,
} from '@/lib/billing/calculator';

describe('Financial Calculator (decimal.js)', () => {
  it('computes exact totals without floating-point drift (0.1 + 0.2)', () => {
    const res = calculateInvoiceTotals([
      { quantity: '1', unitPrice: '0.10', taxRate: '0.19' },
      { quantity: '1', unitPrice: '0.20', taxRate: '0.19' },
    ]);
    expect(res.subtotal).toBe('0.30');
    expect(res.taxTotal).toBe('0.06');
    expect(res.total).toBe('0.36');
  });

  it('applies line discount and global percentage discount accurately', () => {
    const res = calculateInvoiceTotals(
      [{ quantity: '2', unitPrice: '100.00', discountPercent: '10', taxRate: '0.19' }],
      'percentage',
      '10',
    );
    // Gross = 200.00, line disc = 20.00 -> net = 180.00
    // Global disc 10% of 180 = 18.00 -> total disc = 38.00, taxable base = 162.00
    // Tax 19% of 162.00 = 30.78 -> total = 162.00 + 30.78 = 192.78
    expect(res.subtotal).toBe('200.00');
    expect(res.discountTotal).toBe('38.00');
    expect(res.taxTotal).toBe('30.78');
    expect(res.total).toBe('192.78');
  });

  it('rejects negative quantities or prices', () => {
    expect(() =>
      calculateInvoiceTotals([{ quantity: '-1', unitPrice: '10', taxRate: '0' }]),
    ).toThrow();
    expect(() =>
      calculateInvoiceTotals([{ quantity: '1', unitPrice: '-5', taxRate: '0' }]),
    ).toThrow();
  });

  it('computes balance due and due dates', () => {
    expect(calculateBalanceDue('1000.00', '350.25')).toBe('649.75');
    expect(calculateBalanceDue('100.00', '150.00')).toBe('0.00');

    const base = new Date('2026-01-01T00:00:00Z');
    const due30 = computeDueDate(base, 'net_30');
    expect(due30.toISOString().slice(0, 10)).toBe('2026-01-31');
  });
});
