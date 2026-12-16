import { formatDate } from './dates';
import { genderLabel } from './settings-schema';

interface CustomerLike {
  fullName: string; phone: string; normalizedPhone: string; gender: string | null; email: string | null; dateOfBirth: string | null; address: string | null;
  emergencyContactName: string | null; emergencyContactPhone: string | null; emergencyContactRelation: string | null;
}

/** Label/value rows for showing a customer in the admin dashboard. */
export function customerRows(c: CustomerLike, opts: { withName?: boolean } = {}): [string, string | null][] {
  const emergency = [c.emergencyContactName, c.emergencyContactRelation ? `(${c.emergencyContactRelation})` : null, c.emergencyContactPhone ? '+91 ' + c.emergencyContactPhone : null].filter(Boolean).join(' ');
  return [
    ...(opts.withName ? [['Full name', c.fullName] as [string, string]] : []),
    ['Mobile', '+91 ' + c.phone], ['Gender', genderLabel(c.gender)], ['Email', c.email], ['Date of birth', c.dateOfBirth ? formatDate(c.dateOfBirth) : null],
    ['Emergency contact', emergency || null], ['Address', c.address],
  ];
}

/** Initial values for the admin "Edit details" form. */
export function customerFormValues(c: CustomerLike) {
  return {
    fullName: c.fullName, phone: c.normalizedPhone, gender: c.gender ?? '', email: c.email ?? '', dateOfBirth: c.dateOfBirth ?? '', address: c.address ?? '',
    emergencyContactName: c.emergencyContactName ?? '', emergencyContactPhone: (c.emergencyContactPhone ?? '').replace(/\D/g, ''), emergencyContactRelation: c.emergencyContactRelation ?? '',
  };
}
