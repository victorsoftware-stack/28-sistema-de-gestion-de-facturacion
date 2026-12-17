import Decimal from 'decimal.js';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export interface LineInput {
  quantity: string | number;
  unitPrice: string | number;
  discountPercent?: string | number;
  /** Tasa decimal, ej. 0.19 para 19% */
  taxRate: string | number;
}

export interface CalculatedLine {
  lineSubtotal: string;
  lineDiscount: string;
  lineTax: string;
  lineTotal: string;
}

export interface CalculatedInvoice {
  lines: CalculatedLine[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
}

export type GlobalDiscountType = 'none' | 'percentage' | 'fixed';

/**
 * Calcula montos exactos de líneas y totales de factura usando `decimal.js`.
 * Nunca usa aritmética flotante nativa de JS para evitar errores de redondeo.
 */
export function calculateInvoiceTotals(
  lines: LineInput[],
  discountType: GlobalDiscountType = 'none',
  discountValue: string | number = '0',
): CalculatedInvoice {
  if (lines.length === 0) {
    return {
      lines: [],
      subtotal: '0.00',
      discountTotal: '0.00',
      taxTotal: '0.00',
      total: '0.00',
    };
  }

  let rawSubtotal = new Decimal(0);
  let lineDiscountSum = new Decimal(0);
  const intermediate = lines.map((line) => {
    const qty = new Decimal(line.quantity);
    const price = new Decimal(line.unitPrice);
    const discPct = new Decimal(line.discountPercent ?? 0);
    const rate = new Decimal(line.taxRate);

    if (qty.lte(0)) throw new Error('Quantity must be greater than zero');
    if (price.lt(0)) throw new Error('Unit price cannot be negative');
    if (discPct.lt(0) || discPct.gt(100)) throw new Error('Discount percent must be between 0 and 100');
    if (rate.lt(0)) throw new Error('Tax rate cannot be negative');

    const gross = qty.mul(price);
    const lineDisc = gross.mul(discPct).div(100);
    const netBeforeTax = gross.sub(lineDisc);
    const tax = netBeforeTax.mul(rate);

    rawSubtotal = rawSubtotal.add(gross);
    lineDiscountSum = lineDiscountSum.add(lineDisc);

    return {
      gross,
      lineDisc,
      netBeforeTax,
      tax,
    };
  });

  const netAfterLineDiscounts = rawSubtotal.sub(lineDiscountSum);
  let globalDiscount = new Decimal(0);
  const discVal = new Decimal(discountValue || 0);

  if (discVal.lt(0)) {
    throw new Error('Global discount cannot be negative');
  }

  if (discountType === 'percentage') {
    if (discVal.gt(100)) throw new Error('Global discount percentage cannot exceed 100%');
    globalDiscount = netAfterLineDiscounts.mul(discVal).div(100);
  } else if (discountType === 'fixed') {
    if (discVal.gt(netAfterLineDiscounts)) {
      throw new Error('Global fixed discount cannot exceed net subtotal');
    }
    globalDiscount = discVal;
  }

  // Si hay descuento global, prorratear proporcionalmente sobre la base imponible de cada línea
  const globalFactor =
    netAfterLineDiscounts.gt(0) && globalDiscount.gt(0)
      ? netAfterLineDiscounts.sub(globalDiscount).div(netAfterLineDiscounts)
      : new Decimal(1);

  let totalTax = new Decimal(0);
  const calculatedLines: CalculatedLine[] = intermediate.map((item, idx) => {
    const lineSubtotal = item.gross.toDecimalPlaces(2);
    const lineDiscount = item.lineDisc.toDecimalPlaces(2);
    const adjustedBase = item.netBeforeTax.mul(globalFactor);
    const lineRate = new Decimal(lines[idx].taxRate);
    const lineTax = adjustedBase.mul(lineRate).toDecimalPlaces(2);
    const lineTotal = item.netBeforeTax.sub(item.netBeforeTax.mul(new Decimal(1).sub(globalFactor))).add(lineTax).toDecimalPlaces(2);

    totalTax = totalTax.add(lineTax);

    return {
      lineSubtotal: lineSubtotal.toFixed(2),
      lineDiscount: lineDiscount.toFixed(2),
      lineTax: lineTax.toFixed(2),
      lineTotal: lineTotal.toFixed(2),
    };
  });

  const finalSubtotal = rawSubtotal.toDecimalPlaces(2);
  const finalDiscount = lineDiscountSum.add(globalDiscount).toDecimalPlaces(2);
  const finalTax = totalTax.toDecimalPlaces(2);
  const finalTotal = finalSubtotal.sub(finalDiscount).add(finalTax).toDecimalPlaces(2);

  return {
    lines: calculatedLines,
    subtotal: finalSubtotal.toFixed(2),
    discountTotal: finalDiscount.toFixed(2),
    taxTotal: finalTax.toFixed(2),
    total: finalTotal.toFixed(2),
  };
}

/**
 * Calcula el saldo pendiente exacto (total - amountPaid).
 */
export function calculateBalanceDue(total: string | number, amountPaid: string | number): string {
  const t = new Decimal(total);
  const p = new Decimal(amountPaid);
  const diff = t.sub(p).toDecimalPlaces(2);
  return diff.lt(0) ? '0.00' : diff.toFixed(2);
}

/**
 * Suma dos montos decimales con precisión financiera.
 */
export function addAmounts(a: string | number, b: string | number): string {
  return new Decimal(a).add(new Decimal(b)).toDecimalPlaces(2).toFixed(2);
}

/**
 * Compara dos montos: -1 si a < b, 0 si a == b, 1 si a > b.
 */
export function compareAmounts(a: string | number, b: string | number): -1 | 0 | 1 {
  return new Decimal(a).comparedTo(new Decimal(b)) as -1 | 0 | 1;
}

/**
 * Calcula fecha de vencimiento según condiciones de pago.
 */
export function computeDueDate(issueDate: Date, terms: 'cash' | 'net_15' | 'net_30' | 'net_60'): Date {
  const daysMap: Record<typeof terms, number> = {
    cash: 0,
    net_15: 15,
    net_30: 30,
    net_60: 60,
  };
  const due = new Date(issueDate.getTime());
  due.setDate(due.getDate() + daysMap[terms]);
  return due;
}
