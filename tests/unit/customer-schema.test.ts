import { describe, expect, it } from 'vitest';
import { customerDetailsSchema } from '@/lib/customer-schema';
import { DEFAULT_SETTINGS } from '@/lib/settings-schema';

// Gender is required by default here; make it optional so each test chooses its own rules.
const fields = () => ({ ...structuredClone(DEFAULT_SETTINGS.formFields), gender: { enabled: true, required: false } });
const base = { fullName: 'Arjun Rao', phone: '9876543210' };
const issues = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  r.success ? [] : r.error!.issues.map((i) => `${i.path.join('.')}: ${i.message}`);

describe('customer details validation', () => {
  it('accepts just name and mobile when nothing else is required', () => {
    const r = customerDetailsSchema(fields()).safeParse(base);
    expect(r.success).toBe(true);
  });

  it('turns blank optional fields into "not given"', () => {
    const r = customerDetailsSchema(fields()).safeParse({ ...base, email: '', emergencyContactPhone: '  ' });
    expect(r.success && r.data.email).toBe(undefined);
    expect(r.success && r.data.emergencyContactPhone).toBe(undefined);
  });

  // Regression: with Zod 4, "required" rules on optional fields must still run when the field is left out entirely.
  it('enforces owner-required fields even when the field is missing from the request', () => {
    const f = fields();
    for (const k of ['email', 'gender', 'address', 'dateOfBirth', 'emergencyContactName', 'emergencyContactPhone', 'emergencyContactRelation'] as const) {
      f[k] = { enabled: true, required: true };
    }
    const got = issues(customerDetailsSchema(f).safeParse(base));
    expect(got).toEqual(expect.arrayContaining([
      'email: Email is required',
      'gender: Choose male or female',
      'address: Address is required',
      'dateOfBirth: Date of birth is required',
      'emergencyContactName: Emergency contact name is required',
      'emergencyContactPhone: Emergency contact number is required',
      'emergencyContactRelation: Relationship is required',
    ]));
  });

  it('gives friendly messages for bad values', () => {
    const got = issues(customerDetailsSchema(fields()).safeParse({ fullName: 'A', phone: '123', email: 'not-an-email' }));
    expect(got).toEqual(expect.arrayContaining([
      'fullName: Enter your full name',
      'phone: Enter a valid 10-digit mobile number',
      'email: Enter a valid email address',
    ]));
  });
});
