import { z } from 'zod';
import type { AppSettings } from './settings-schema';
import { isValidMobile, normalizePhone } from './phone';
import { isValidISODate } from './dates';

const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

/** Builds the customer-details validator from the owner's form-field configuration. */
export function customerDetailsSchema(fields: AppSettings['formFields']) {
  const req = (k: keyof AppSettings['formFields']) => fields[k].enabled && fields[k].required;
  return z.object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(80, 'Name is too long').regex(/^[\p{L}\p{M} .'-]+$/u, 'Use letters only'),
    phone: z.string().trim().refine(isValidMobile, 'Enter a valid 10-digit mobile number').transform(normalizePhone),
    email: optionalText(120).refine((v) => !v || z.string().email().safeParse(v).success, 'Enter a valid email address')
      .refine((v) => !req('email') || !!v, 'Email is required'),
    dateOfBirth: optionalText(10).refine((v) => !v || isValidISODate(v), 'Enter a valid date of birth')
      .refine((v) => !req('dateOfBirth') || !!v, 'Date of birth is required'),
    address: optionalText(300).refine((v) => !req('address') || !!v, 'Address is required'),
    emergencyContactName: optionalText(80).refine((v) => !req('emergencyContactName') || !!v, 'Emergency contact name is required'),
    emergencyContactPhone: optionalText(20).refine((v) => !v || isValidMobile(v), 'Enter a valid 10-digit mobile number')
      .transform((v) => (v ? normalizePhone(v) : undefined))
      .refine((v) => !req('emergencyContactPhone') || !!v, 'Emergency contact number is required'),
    emergencyContactRelation: optionalText(40).refine((v) => !req('emergencyContactRelation') || !!v, 'Relationship is required'),
    // .transform() makes the key always parsed, so the 'required' rule also runs when the field is left out.
    gender: z.enum(['MALE', 'FEMALE']).optional().transform((v) => v).refine((v) => !req('gender') || !!v, 'Choose male or female'),
  });
}

export type CustomerDetails = z.output<ReturnType<typeof customerDetailsSchema>>;

/** Drop values for fields the owner has disabled, so we never store data we did not ask for. */
export function stripDisabled(d: CustomerDetails, fields: AppSettings['formFields']): CustomerDetails {
  return {
    fullName: d.fullName,
    phone: d.phone,
    gender: fields.gender.enabled ? d.gender : undefined,
    email: fields.email.enabled ? d.email : undefined,
    dateOfBirth: fields.dateOfBirth.enabled ? d.dateOfBirth : undefined,
    address: fields.address.enabled ? d.address : undefined,
    emergencyContactName: fields.emergencyContactName.enabled ? d.emergencyContactName : undefined,
    emergencyContactPhone: fields.emergencyContactPhone.enabled ? d.emergencyContactPhone : undefined,
    emergencyContactRelation: fields.emergencyContactRelation.enabled ? d.emergencyContactRelation : undefined,
  };
}

/**
 * The short "Tell us about your requirement" enquiry form: name, mobile and gender only.
 * Everything else is collected when the customer joins.
 */
export const enquiryContactSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(80, 'Name is too long').regex(/^[\p{L}\p{M} .'-]+$/u, 'Use letters only'),
  phone: z.string().trim().refine(isValidMobile, 'Enter a valid 10-digit mobile number').transform(normalizePhone),
  gender: z.enum(['MALE', 'FEMALE'], { error: 'Choose male or female' }),
});
