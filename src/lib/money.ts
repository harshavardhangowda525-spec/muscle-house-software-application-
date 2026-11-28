/** All money is integer paise. 100 paise = ₹1. */
export function rupeesToPaise(input: string | number): number {
  const s = String(input).replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error('Invalid amount');
  const [whole, frac = ''] = s.split('.');
  return parseInt(whole, 10) * 100 + parseInt((frac + '00').slice(0, 2), 10);
}

export function paiseToRupeeString(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return sign + whole.toString() + '.' + frac.toString().padStart(2, '0');
}

/** Indian digit grouping: 1,23,456 */
function groupIndian(n: number): string {
  const s = n.toString();
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return rest + ',' + last3;
}

export function formatINR(paise: number, opts: { symbol?: string; decimals?: boolean } = {}): string {
  const symbol = opts.symbol ?? '₹';
  const neg = paise < 0;
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const showDec = opts.decimals ?? frac !== 0;
  return (neg ? '− ' : '') + symbol + groupIndian(whole) + (showDec ? '.' + frac.toString().padStart(2, '0') : '');
}

/** Tax in basis points (1800 = 18%), rounded half-up to the nearest paisa. */
export function taxOn(paise: number, basisPoints: number): number {
  return Math.round((paise * basisPoints) / 10000);
}

export interface PriceBreakdown {
  basePricePaise: number;
  discountPaise: number;
  registrationFeePaise: number;
  taxPaise: number;
  payableAmountPaise: number;
}

export function computeBreakdown(plan: { originalPricePaise: number; finalPricePaise: number; registrationFeePaise: number; taxBasisPoints: number }): PriceBreakdown {
  const base = Math.max(plan.originalPricePaise, plan.finalPricePaise);
  const discount = base - plan.finalPricePaise;
  const taxable = plan.finalPricePaise + plan.registrationFeePaise;
  const tax = taxOn(taxable, plan.taxBasisPoints);
  return {
    basePricePaise: base,
    discountPaise: discount,
    registrationFeePaise: plan.registrationFeePaise,
    taxPaise: tax,
    payableAmountPaise: taxable + tax,
  };
}
