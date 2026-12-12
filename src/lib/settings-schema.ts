import { z } from 'zod';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex colour such as #C6F432');
const fieldCfg = z.object({ enabled: z.boolean(), required: z.boolean() });

export const settingsSchema = z.object({
  gymName: z.string().trim().min(1).max(80),
  logoFile: z.string().nullable(),
  homeImages: z.array(z.string()).max(8),
  primaryColor: hex,
  secondaryColor: hex,
  welcomeHeadline: z.string().trim().min(1).max(80),
  welcomeMessage: z.string().trim().max(240),
  contactPhone: z.string().trim().max(40),
  contactEmail: z.string().trim().max(120),
  address: z.string().trim().max(300),
  membershipCardNote: z.string().trim().max(160),
  pdfFooterNote: z.string().trim().max(300),
  whatsappNumber: z.string().trim().max(20).refine((v) => !v || /^\+?\d{10,15}$/.test(v.replace(/[\s-]/g, '')), 'Enter a WhatsApp number with country code, e.g. 919845012345'),
  offerTitle: z.string().trim().max(60),
  offerBanner: z.string().trim().max(300),
  referencePrefix: z.string().trim().regex(/^[A-Z0-9]{2,6}$/, '2–6 capital letters or digits'),
  payment: z.object({
    mode: z.enum(['UPI_ID', 'MERCHANT_QR']),
    upiId: z.string().trim().max(120),
    payeeName: z.string().trim().max(60),
    merchantQrFile: z.string().nullable(),
    instructions: z.string().trim().max(400),
  }),
  formFields: z.object({
    email: fieldCfg,
    dateOfBirth: fieldCfg,
    address: fieldCfg,
    emergencyContactName: fieldCfg,
    emergencyContactPhone: fieldCfg,
    emergencyContactRelation: fieldCfg,
    gender: fieldCfg,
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
  enquiry: z.object({ requireTermsAcceptance: z.boolean() }),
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

export const DEFAULT_SETTINGS: AppSettings = {
  gymName: 'Your Gym Name',
  logoFile: null,
  homeImages: [],
  primaryColor: '#C6F432',
  secondaryColor: '#3DD9C1',
  welcomeHeadline: 'Stronger starts today.',
  welcomeMessage: 'Explore our memberships, register in a few minutes, or pick up where you left off.',
  contactPhone: '',
  contactEmail: '',
  address: '',
  membershipCardNote: 'Prices include all fees shown.',
  pdfFooterNote: '',
  whatsappNumber: '',
  offerTitle: '',
  offerBanner: '',
  referencePrefix: 'GYM',
  payment: { mode: 'UPI_ID', upiId: '', payeeName: '', merchantQrFile: null, instructions: 'Need help paying? Please ask at reception.' },
  formFields: {
    email: { enabled: true, required: false },
    dateOfBirth: { enabled: true, required: false },
    address: { enabled: true, required: false },
    emergencyContactName: { enabled: true, required: false },
    emergencyContactPhone: { enabled: true, required: false },
    emergencyContactRelation: { enabled: true, required: false },
    gender: { enabled: true, required: false },
    preferredStartDate: { enabled: true, required: true },
  },
  // Warning appears after 60 s without a touch, then counts down 20 s before resetting.
  kiosk: { inactivitySeconds: 80, warningSeconds: 20, completionResetSeconds: 30 },
  minors: { allowMinors: false, minimumAge: 16, guardianRequiredUnder: 18 },
  enquiry: { requireTermsAcceptance: false },
  backup: { autoDailyEnabled: true, autoHour: 22, retainCount: 30, externalDir: '' },
  retention: { closedEnquiryRetentionDays: 730 },
  demoMode: false,
};

export const FIELD_LABELS: Record<FieldKey, string> = {
  email: 'Email address',
  dateOfBirth: 'Date of birth',
  address: 'Address',
  emergencyContactName: 'Emergency contact name',
  emergencyContactPhone: 'Emergency contact number',
  emergencyContactRelation: 'Emergency contact relationship',
  gender: 'Gender',
  preferredStartDate: 'Preferred start date',
};

export const LEAD_SOURCES = ['Instagram', 'Walk-in / saw the gym', 'Google', 'Friend or family', 'Flyer / banner', 'Other'] as const;
export const GENDERS = ['MALE', 'FEMALE'] as const;
