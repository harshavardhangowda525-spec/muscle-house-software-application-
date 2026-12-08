import { z } from 'zod';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex colour such as #C6F432');
const fieldCfg = z.object({ enabled: z.boolean(), required: z.boolean() });

export const settingsSchema = z.object({
  gymName: z.string().trim().min(1).max(80),
  logoFile: z.string().nullable(),
  primaryColor: hex,
  secondaryColor: hex,
  welcomeHeadline: z.string().trim().min(1).max(80),
  welcomeMessage: z.string().trim().max(240),
  contactPhone: z.string().trim().max(40),
  contactEmail: z.string().trim().max(120),
  address: z.string().trim().max(300),
  membershipCardNote: z.string().trim().max(160),
  promo: z.object({
    title: z.string().trim().max(60),
    tagline: z.string().trim().max(200),
  }),
  pdfFooterNote: z.string().trim().max(300),
  referencePrefix: z.string().trim().regex(/^[A-Z0-9]{2,6}$/, '2–6 capital letters or digits'),
  payment: z.object({
    mode: z.enum(['UPI_ID', 'MERCHANT_QR']),
    upiId: z.string().trim().max(120),
    payeeName: z.string().trim().max(60),
    merchantQrFile: z.string().nullable(),
    instructions: z.string().trim().max(400),
  }),
  formFields: z.object({
    gender: fieldCfg,
    email: fieldCfg,
    dateOfBirth: fieldCfg,
    address: fieldCfg,
    emergencyContactName: fieldCfg,
    emergencyContactPhone: fieldCfg,
    emergencyContactRelation: fieldCfg,
    preferredStartDate: fieldCfg,
  }),
  kiosk: z.object({
    inactivitySeconds: z.number().int().min(30).max(900),
    warningSeconds: z.number().int().min(5).max(60),
    completionResetSeconds: z.number().int().min(10).max(300),
  }),
  minors: z.object({
    allowMinors: z.boolean(),
    minimumAge: z.number().int().min(5).max(18),
    guardianRequiredUnder: z.number().int().min(10).max(21),
  }),
  enquiry: z.object({
    requireTermsAcceptance: z.boolean(),
    leadSources: z.array(z.string().trim().min(1).max(40)).max(20),
  }),
  backup: z.object({
    autoDailyEnabled: z.boolean(),
    autoHour: z.number().int().min(0).max(23),
    retainCount: z.number().int().min(3).max(365),
    externalDir: z.string().trim().max(500),
  }),
  retention: z.object({ closedEnquiryRetentionDays: z.number().int().min(30).max(3650) }),
  demoMode: z.boolean(),
});

export type AppSettings = z.infer<typeof settingsSchema>;
export type FieldKey = keyof AppSettings['formFields'];

export const DEFAULT_LEAD_SOURCES = ['Walk-in', 'Instagram', 'Facebook', 'Google search', 'Friend or family', 'Banner or flyer', 'Other'] as const;

export const GENDERS = [{ value: 'MALE', label: 'Male' }, { value: 'FEMALE', label: 'Female' }] as const;
export const genderLabel = (g: string | null | undefined) => GENDERS.find((x) => x.value === g)?.label ?? null;

export const DEFAULT_SETTINGS: AppSettings = {
  gymName: 'Your Gym Name',
  logoFile: null,
  primaryColor: '#C6F432',
  secondaryColor: '#3DD9C1',
  welcomeHeadline: 'Stronger starts today.',
  welcomeMessage: 'Explore our memberships, register in a few minutes, or pick up where you left off.',
  contactPhone: '',
  contactEmail: '',
  address: '',
  membershipCardNote: 'Prices include all fees shown.',
  promo: { title: '', tagline: '' },
  pdfFooterNote: '',
  referencePrefix: 'GYM',
  payment: { mode: 'UPI_ID', upiId: '', payeeName: '', merchantQrFile: null, instructions: 'Need help paying? Please ask at reception.' },
  formFields: {
    gender: { enabled: true, required: true },
    email: { enabled: true, required: false },
    dateOfBirth: { enabled: true, required: false },
    address: { enabled: true, required: false },
    emergencyContactName: { enabled: true, required: false },
    emergencyContactPhone: { enabled: true, required: false },
    emergencyContactRelation: { enabled: true, required: false },
    preferredStartDate: { enabled: true, required: true },
  },
  kiosk: { inactivitySeconds: 90, warningSeconds: 20, completionResetSeconds: 30 },
  minors: { allowMinors: false, minimumAge: 16, guardianRequiredUnder: 18 },
  enquiry: { requireTermsAcceptance: false, leadSources: [...DEFAULT_LEAD_SOURCES] },
  backup: { autoDailyEnabled: true, autoHour: 22, retainCount: 30, externalDir: '' },
  retention: { closedEnquiryRetentionDays: 730 },
  demoMode: false,
};

export const FIELD_LABELS: Record<FieldKey, string> = {
  gender: 'Gender',
  email: 'Email address',
  dateOfBirth: 'Date of birth',
  address: 'Address',
  emergencyContactName: 'Emergency contact name',
  emergencyContactPhone: 'Emergency contact number',
  emergencyContactRelation: 'Emergency contact relationship',
  preferredStartDate: 'Preferred start date',
};
