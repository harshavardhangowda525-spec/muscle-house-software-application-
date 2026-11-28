import { describe, expect, it } from 'vitest';
import { computeBreakdown, formatINR, rupeesToPaise, taxOn } from '@/lib/money';
import { isValidMobile, normalizePhone, maskPhone } from '@/lib/phone';
import { buildUpiUri, isValidVpa } from '@/lib/upi';
import { parseTerms } from '@/lib/terms-format';

describe('money (integer paise)', () => {
  it('parses rupees without floating point error', () => {
    expect(rupeesToPaise('4,000')).toBe(400000);
    expect(rupeesToPaise('0.1')).toBe(10);
    expect(rupeesToPaise('1499.99')).toBe(149999);
    expect(() => rupeesToPaise('12.345')).toThrow();
    expect(() => rupeesToPaise('-5')).toThrow();
  });
  it('formats with Indian grouping', () => {
    expect(formatINR(28650000)).toBe('₹2,86,500');
    expect(formatINR(400000, { symbol: 'INR ', decimals: true })).toBe('INR 4,000.00');
  });
  it('computes payable amounts with fees, discounts and tax', () => {
    expect(taxOn(100000, 1800)).toBe(18000);
    const b = computeBreakdown({ originalPricePaise: 450000, finalPricePaise: 400000, registrationFeePaise: 50000, taxBasisPoints: 1800 });
    expect(b).toEqual({ basePricePaise: 450000, discountPaise: 50000, registrationFeePaise: 50000, taxPaise: 81000, payableAmountPaise: 531000 });
  });
});

describe('phone numbers', () => {
  it('normalizes common Indian formats', () => {
    expect(normalizePhone('+91 98450 12345')).toBe('9845012345');
    expect(normalizePhone('09845012345')).toBe('9845012345');
    expect(isValidMobile('98450 1234')).toBe(false);
    expect(isValidMobile('5845012345')).toBe(false);
    expect(maskPhone('9845012345')).toBe('+91 ••••• •2345');
  });
});

describe('UPI QR payload', () => {
  it('builds a valid upi://pay URI with the exact amount', () => {
    const uri = buildUpiUri({ vpa: 'gym@okhdfcbank', payeeName: 'Muscle House', amountPaise: 400000, note: 'GYM-MEM-2026-0001 Quarterly', reference: 'GYM-MEM-2026-0001' });
    expect(uri).toBe('upi://pay?pa=gym%40okhdfcbank&pn=Muscle%20House&am=4000.00&cu=INR&tn=GYM-MEM-2026-0001%20Quarterly&tr=GYM-MEM-2026-0001');
  });
  it('validates UPI IDs', () => {
    expect(isValidVpa('gym.house@ybl')).toBe(true);
    expect(isValidVpa('not a vpa')).toBe(false);
    expect(() => buildUpiUri({ vpa: 'x', payeeName: 'A B', amountPaise: 100, note: '' })).toThrow();
  });
});

describe('terms formatting', () => {
  it('parses headings, numbered clauses, bullets and paragraphs', () => {
    const b = parseTerms('# 1. Membership\n1.1 First\n1.2 Second\n\n## Note\n- point\nPlain paragraph\ncontinues');
    expect(b.map((x) => x.type)).toEqual(['h1', 'clause', 'clause', 'h2', 'bullet', 'p']);
    expect(b[1]).toEqual({ type: 'clause', number: '1.1', text: 'First' });
    expect(b[5]).toEqual({ type: 'p', text: 'Plain paragraph continues' });
  });
});
