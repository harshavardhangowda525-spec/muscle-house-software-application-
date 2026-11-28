/** UPI deep-link helpers (NPCI "upi://pay" URI). No payment confirmation is implied. */
export const VPA_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,255}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

export function isValidVpa(vpa: string): boolean {
  return VPA_PATTERN.test((vpa || '').trim());
}

export function isValidPayeeName(name: string): boolean {
  const n = (name || '').trim();
  return n.length >= 2 && n.length <= 60 && /^[\p{L}\p{N} .&'()-]+$/u.test(n);
}

export function buildUpiUri(opts: { vpa: string; payeeName: string; amountPaise: number; note: string; reference?: string }): string {
  if (!isValidVpa(opts.vpa)) throw new Error('Invalid UPI ID');
  if (!isValidPayeeName(opts.payeeName)) throw new Error('Invalid payee name');
  if (!Number.isInteger(opts.amountPaise) || opts.amountPaise <= 0) throw new Error('Invalid amount');
  const amount = (opts.amountPaise / 100).toFixed(2);
  const note = opts.note.replace(/[^\p{L}\p{N} .\-/#]/gu, '').slice(0, 50);
  const params: [string, string][] = [
    ['pa', opts.vpa.trim()],
    ['pn', opts.payeeName.trim()],
    ['am', amount],
    ['cu', 'INR'],
    ['tn', note],
  ];
  if (opts.reference) params.push(['tr', opts.reference.replace(/[^A-Za-z0-9-]/g, '').slice(0, 35)]);
  return 'upi://pay?' + params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}
