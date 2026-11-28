/** Indian mobile numbers. Stored normalized as 10 digits. */
export function normalizePhone(input: string): string {
  let digits = (input || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

export function isValidMobile(input: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizePhone(input));
}

export function displayPhone(normalized: string): string {
  return normalized.length === 10 ? `${normalized.slice(0, 5)} ${normalized.slice(5)}` : normalized;
}

export function maskPhone(normalized: string): string {
  return normalized.length === 10 ? `+91 ••••• •${normalized.slice(6)}` : '••••';
}
