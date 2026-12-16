import { z } from 'zod';
import QRCode from 'qrcode';
import type { Prisma } from '@prisma/client';
import { prisma, type Tx, writeTx } from '../db';
import { audit } from '../audit';
import { AppError, notFound } from '../errors';
import { getSettings } from '../settings';
import { nextReference } from '../references';
import { issueKioskToken } from '../tokens';
import { createCustomer, updateCustomerDetails } from './customers';
import { getUsableTerms, needsTermsAcceptance, recordAcceptance } from './terms';
import { customerDetailsSchema, stripDisabled } from '@/lib/customer-schema';
import { addDays, ageOn, isValidISODate, todayISO } from '@/lib/dates';
import { toPlanDTO, snapshotOf, parseSnapshot, planTitle, snapshotExpiry } from '@/lib/plan';
import { buildUpiUri, isValidPayeeName, isValidVpa } from '@/lib/upi';
import { isValidMobile, normalizePhone, displayPhone } from '@/lib/phone';
import type { AppSettings } from '@/lib/settings-schema';

export const MEMBERSHIP_STATUSES = ['PENDING_PAYMENT', 'AWAITING_VERIFICATION', 'ACTIVE', 'EXPIRED', 'CANCELLED'] as const;
export const PAYMENT_STATUSES = ['NOT_INITIATED', 'PENDING', 'AWAITING_VERIFICATION', 'VERIFIED', 'REJECTED', 'CANCELLED'] as const;
const MAX_START_AHEAD_DAYS = 90;

const guardianSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().refine(isValidMobile, 'Enter a valid 10-digit mobile number').transform(normalizePhone),
  consent: z.literal(true, { errorMap: () => ({ message: 'Guardian consent is required' }) }),
}).nullable().optional();

function validateStartDate(start: string): void {
  const today = todayISO();
  if (!isValidISODate(start)) throw new AppError('Choose a valid start date.', 422, 'VALIDATION');
  if (start < today) throw new AppError('The start date cannot be in the past.', 422, 'VALIDATION');
  if (start > addDays(today, MAX_START_AHEAD_DAYS)) throw new AppError(`The start date must be within ${MAX_START_AHEAD_DAYS} days.`, 422, 'VALIDATION');
}

/** Minimum-age and guardian rules. Returns whether guardian consent is required. */
export function checkAge(dob: string | undefined, settings: AppSettings, on: string = todayISO()): { guardianRequired: boolean } {
  if (!dob) return { guardianRequired: false };
  const age = ageOn(dob, on);
  if (age < 0 || age > 110) throw new AppError('Please check your date of birth.', 422, 'VALIDATION');
  if (age < settings.minors.guardianRequiredUnder) {
    if (!settings.minors.allowMinors) throw new AppError(`Memberships are available from age ${settings.minors.guardianRequiredUnder}. Please ask reception.`, 422, 'MINOR_NOT_ALLOWED');
    if (age < settings.minors.minimumAge) throw new AppError(`The minimum age for membership is ${settings.minors.minimumAge}.`, 422, 'BELOW_MIN_AGE');
    return { guardianRequired: true };
  }
  return { guardianRequired: false };
}

interface CreateArgs {
  tx: Tx;
  settings: AppSettings;
  customerId: string;
  enquiryId: string | null;
  planId: string;
  /** Personal-training packages bought together with a membership plan: one registration, one payment. */
  addOnPlanIds?: string[];
  startDate: string;
  submissionKey?: string;
  guardian?: { name: string; phone: string } | null;
}

async function createMembershipRecord(a: CreateArgs) {
  const plan = await a.tx.membershipPlan.findFirst({ where: { id: a.planId, isActive: true } });
  if (!plan) throw new AppError('That membership plan is no longer available. Please choose another.', 409, 'PLAN_UNAVAILABLE');
  const dto = toPlanDTO(plan);
  const addOnIds = [...new Set(a.addOnPlanIds ?? [])].filter((id) => id !== plan.id);
  const addOns = addOnIds.length ? (await a.tx.membershipPlan.findMany({ where: { id: { in: addOnIds }, isActive: true } })).map(toPlanDTO) : [];
  if (addOns.length !== addOnIds.length) throw new AppError('That package is no longer available. Please choose another.', 409, 'PLAN_UNAVAILABLE');
  if (addOns.some((p) => p.category !== 'PERSONAL_TRAINING') || (addOns.length && dto.category !== 'MEMBERSHIP')) {
    throw new AppError('Choose one gym membership and, if you like, a personal training package.', 422, 'VALIDATION');
  }
  const snap = { ...snapshotOf(dto), ...(addOns.length ? { addOns: addOns.map(snapshotOf) } : {}) };
  const all = [dto, ...addOns];
  const sum = (k: keyof typeof dto.breakdown) => all.reduce((n, p) => n + p.breakdown[k], 0);
  const ref = await nextReference(a.tx, 'MEM', a.settings.referencePrefix);
  const m = await a.tx.membership.create({
    data: {
      membershipReference: ref,
      customerId: a.customerId,
      enquiryId: a.enquiryId,
      planId: plan.id,
      planSnapshot: JSON.stringify(snap),
      basePricePaise: sum('basePricePaise'),
      discountPaise: sum('discountPaise'),
      registrationFeePaise: sum('registrationFeePaise'),
      taxPaise: sum('taxPaise'),
      payableAmountPaise: sum('payableAmountPaise'),
      startDate: a.startDate,
      expiryDate: snapshotExpiry(a.startDate, snap),
      membershipStatus: 'PENDING_PAYMENT',
      guardianName: a.guardian?.name ?? null,
      guardianPhone: a.guardian ? displayPhone(a.guardian.phone) : null,
      guardianConsentAt: a.guardian ? new Date() : null,
      submissionKey: a.submissionKey,
    },
  });
  await a.tx.payment.create({ data: { membershipId: m.id, amountPaise: m.payableAmountPaise, paymentMethod: 'UPI', status: 'PENDING' } });
  return m;
}

/**
 * Kiosk registration — either brand new (details supplied) or continuing a verified
 * enquiry (enquiryId from a signed kiosk token). Creates the registration in
 * PENDING_PAYMENT with a pending payment, inside one transaction.
 */
export async function createKioskRegistration(input: unknown, continuingEnquiryId: string | null) {
  const settings = await getSettings();
  const v = z.object({
    details: customerDetailsSchema(settings.formFields),
    planId: z.string().min(1),
    addOnPlanIds: z.array(z.string().min(1)).max(3).optional(),
    startDate: z.string().optional(),
    acceptTerms: z.boolean().default(false),
    termsVersionId: z.string().nullable().optional(),
    guardian: guardianSchema,
    submissionKey: z.string().regex(/^[A-Za-z0-9-]{16,64}$/),
  }).parse(input);

  const already = await prisma.membership.findUnique({ where: { submissionKey: v.submissionKey } });
  if (already) return { membershipId: already.id, membershipReference: already.membershipReference, token: issueKioskToken('membership', already.id) };

  const terms = await getUsableTerms();
  if (!terms) throw new AppError('Registration is not available yet: the gym has not published its official terms and conditions. Please ask at reception.', 409, 'TERMS_NOT_CONFIGURED');

  const details = stripDisabled(v.details, settings.formFields);
  const start = settings.formFields.preferredStartDate.enabled && v.startDate ? v.startDate : todayISO();
  validateStartDate(start);
  const { guardianRequired } = checkAge(details.dateOfBirth, settings);
  if (guardianRequired && !v.guardian) throw new AppError('A parent or guardian must give consent for members under ' + settings.minors.guardianRequiredUnder + '.', 422, 'GUARDIAN_REQUIRED');

  const m = await writeTx(async (tx) => {
    let customerId: string;
    let enquiryId: string | null = null;
    if (continuingEnquiryId) {
      const e = await tx.enquiry.findUnique({ where: { id: continuingEnquiryId } });
      if (!e || e.archivedAt || e.status === 'CLOSED' || e.status === 'CONVERTED') throw new AppError('This enquiry can no longer be continued. Please ask reception.', 409);
      customerId = e.customerId;
      enquiryId = e.id;
      await updateCustomerDetails(tx, customerId, details);
    } else {
      customerId = (await createCustomer(tx, details)).id;
    }
    const termsState = await needsTermsAcceptance(customerId, tx);
    if (termsState.required) {
      if (!v.acceptTerms || v.termsVersionId !== terms.id) throw new AppError('Please read and accept the current gym terms to continue.', 422, 'TERMS_REQUIRED');
    }
    const created = await createMembershipRecord({
      tx, settings, customerId, enquiryId, planId: v.planId, addOnPlanIds: v.addOnPlanIds, startDate: start, submissionKey: v.submissionKey,
      guardian: guardianRequired && v.guardian ? { name: v.guardian.name, phone: v.guardian.phone } : null,
    });
    if (v.acceptTerms && v.termsVersionId) {
      await recordAcceptance(tx, { customerId, termsVersionId: v.termsVersionId, context: 'REGISTRATION', membershipId: created.id, enquiryId: enquiryId ?? undefined, guardianName: v.guardian?.name ?? null });
    }
    if (enquiryId) await tx.enquiry.update({ where: { id: enquiryId }, data: { status: 'READY' } });
    await audit({ action: 'REGISTRATION_CREATED', entityType: 'Membership', entityId: created.id, summary: `${created.membershipReference} via kiosk${enquiryId ? ' (from enquiry)' : ''}` }, tx);
    return created;
  });
  return { membershipId: m.id, membershipReference: m.membershipReference, token: issueKioskToken('membership', m.id) };
}

/** Everything the kiosk payment screen needs. QR is generated server-side. */
export async function getPaymentScreen(membershipId: string) {
  const settings = await getSettings();
  const m = await prisma.membership.findUnique({ where: { id: membershipId }, include: { customer: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } } });
  if (!m) throw notFound('Registration');
  const snap = parseSnapshot(m.planSnapshot);
  const pay = settings.payment;
  let qr: { kind: 'GENERATED'; dataUrl: string; uri: string } | { kind: 'MERCHANT'; imageUrl: string } | { kind: 'UNAVAILABLE' };
  if (pay.mode === 'MERCHANT_QR' && pay.merchantQrFile) {
    qr = { kind: 'MERCHANT', imageUrl: `/api/files/payment-qr/${encodeURIComponent(pay.merchantQrFile)}` };
  } else if (pay.mode === 'UPI_ID' && isValidVpa(pay.upiId) && isValidPayeeName(pay.payeeName)) {
    const uri = buildUpiUri({ vpa: pay.upiId, payeeName: pay.payeeName, amountPaise: m.payableAmountPaise, note: `${m.membershipReference} ${snap ? planTitle(snap) : 'Membership'}`, reference: m.membershipReference });
    qr = { kind: 'GENERATED', uri, dataUrl: await QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', margin: 1, width: 640 }) };
  } else {
    qr = { kind: 'UNAVAILABLE' };
  }
  return {
    membershipReference: m.membershipReference,
    firstName: m.customer.fullName.split(' ')[0],
    planName: snap ? planTitle(snap) : 'Membership',
    duration: snap ? { n: snap.duration, unit: snap.durationUnit } : null,
    payablePaise: m.payableAmountPaise,
    gymName: settings.gymName,
    contactPhone: settings.contactPhone,
    payeeName: pay.payeeName || settings.gymName,
    instructions: pay.instructions,
    status: m.membershipStatus,
    paymentStatus: m.payments[0]?.status ?? 'NOT_INITIATED',
    paymentMethod: m.payments[0]?.paymentMethod ?? 'UPI',
    qr,
  };
}

/** Customer says "I have paid". This NEVER activates the membership — staff must verify. */
/**
 * The customer picks how they will pay:
 * - UPI: they say "I have paid" after scanning the QR.
 * - CASH / CARD: they will pay at the front desk (cards need the desk's card machine; the kiosk takes no card details).
 * Either way the payment goes to the staff queue and only staff can confirm it was received.
 */
export async function declarePayment(membershipId: string, transactionReference?: string | null, method: unknown = 'UPI') {
  const txn = z.string().trim().regex(/^[A-Za-z0-9]{6,35}$/, 'Transaction ID should be 6–35 letters or digits').optional().nullable()
    .parse(transactionReference ? transactionReference : null);
  const how = z.enum(['UPI', 'CASH', 'CARD']).parse(method ?? 'UPI');
  return writeTx(async (tx) => {
    const m = await tx.membership.findUnique({ where: { id: membershipId }, include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } } });
    if (!m) throw notFound('Registration');
    if (!['PENDING_PAYMENT', 'AWAITING_VERIFICATION'].includes(m.membershipStatus)) throw new AppError('This registration is not awaiting payment.', 409);
    let p = m.payments[0];
    if (!p || ['REJECTED', 'CANCELLED', 'VERIFIED'].includes(p.status)) {
      p = await tx.payment.create({ data: { membershipId: m.id, amountPaise: m.payableAmountPaise, paymentMethod: 'UPI', status: 'PENDING' } });
    }
    await tx.payment.update({
      where: { id: p.id },
      data: { status: 'AWAITING_VERIFICATION', paymentMethod: how, submittedAt: p.submittedAt ?? new Date(), transactionReference: how === 'UPI' ? (txn ?? p.transactionReference) : null },
    });
    await tx.membership.update({ where: { id: m.id }, data: { membershipStatus: 'AWAITING_VERIFICATION' } });
    await audit({ action: 'PAYMENT_DECLARED', entityType: 'Payment', entityId: p.id, summary: how === 'UPI' ? `${m.membershipReference} by UPI${txn ? ' with transaction ID' : ''}` : `${m.membershipReference}: will pay by ${how.toLowerCase()} at the front desk` }, tx);
    return { status: 'AWAITING_VERIFICATION' as const, method: how };
  });
}

// ---------------- Admin ----------------

export async function verifyPayment(paymentId: string, input: unknown, adminId: string) {
  const v = z.object({
    method: z.enum(['UPI', 'CASH', 'CARD', 'OTHER']).default('UPI'),
    transactionReference: z.string().trim().max(40).optional(),
    note: z.string().trim().max(500).optional(),
    confirmReceived: z.literal(true, { errorMap: () => ({ message: 'Confirm you have checked the payment was received' }) }),
  }).parse(input);
  return writeTx(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId }, include: { membership: true } });
    if (!p) throw notFound('Payment');
    if (!['PENDING', 'AWAITING_VERIFICATION'].includes(p.status)) throw new AppError(`This payment is already ${p.status.toLowerCase().replace('_', ' ')}.`, 409);
    const m = p.membership;
    if (!['PENDING_PAYMENT', 'AWAITING_VERIFICATION'].includes(m.membershipStatus)) throw new AppError('This registration is not awaiting payment.', 409);
    const snap = parseSnapshot(m.planSnapshot);
    // If the requested start date has passed while waiting, start today so the member gets the full period.
    const start = m.startDate < todayISO() ? todayISO() : m.startDate;
    const expiry = snap ? snapshotExpiry(start, snap) : m.expiryDate;
    await tx.payment.update({
      where: { id: p.id },
      data: { status: 'VERIFIED', verifiedAt: new Date(), verifiedById: adminId, paymentMethod: v.method, verificationNote: v.note ?? null, transactionReference: v.transactionReference || p.transactionReference },
    });
    await tx.membership.update({ where: { id: m.id }, data: { membershipStatus: 'ACTIVE', activatedAt: new Date(), startDate: start, expiryDate: expiry } });
    if (m.enquiryId) await tx.enquiry.update({ where: { id: m.enquiryId }, data: { status: 'CONVERTED', convertedAt: new Date() } });
    await audit({ adminId, action: 'PAYMENT_VERIFIED', entityType: 'Payment', entityId: p.id, summary: `${m.membershipReference}: ${p.amountPaise} paise by ${v.method}; membership active ${start} to ${expiry}${v.note ? '; note: ' + v.note : ''}` }, tx);
    return { membershipId: m.id };
  });
}

export async function rejectPayment(paymentId: string, reason: string, adminId: string) {
  const r = z.string().trim().min(3, 'Give a reason').max(500).parse(reason);
  return writeTx(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId }, include: { membership: true } });
    if (!p) throw notFound('Payment');
    if (!['PENDING', 'AWAITING_VERIFICATION'].includes(p.status)) throw new AppError('Only pending payments can be rejected.', 409);
    await tx.payment.update({ where: { id: p.id }, data: { status: 'REJECTED', rejectedAt: new Date(), rejectedReason: r } });
    await tx.membership.update({ where: { id: p.membershipId }, data: { membershipStatus: 'PENDING_PAYMENT' } });
    await tx.payment.create({ data: { membershipId: p.membershipId, amountPaise: p.amountPaise, paymentMethod: 'UPI', status: 'PENDING' } });
    await audit({ adminId, action: 'PAYMENT_REJECTED', entityType: 'Payment', entityId: p.id, summary: `${p.membership.membershipReference}: ${r}` }, tx);
    return { membershipId: p.membershipId };
  });
}

export async function cancelMembership(id: string, reason: string, adminId: string) {
  const r = z.string().trim().min(3, 'Give a reason for cancelling').max(500).parse(reason);
  await writeTx(async (tx) => {
    const m = await tx.membership.findUnique({ where: { id } });
    if (!m) throw notFound('Membership');
    if (m.membershipStatus === 'CANCELLED') throw new AppError('Already cancelled.', 409);
    await tx.membership.update({ where: { id }, data: { membershipStatus: 'CANCELLED', cancelledAt: new Date(), cancelReason: r } });
    await tx.payment.updateMany({ where: { membershipId: id, status: { in: ['PENDING', 'AWAITING_VERIFICATION', 'NOT_INITIATED'] } }, data: { status: 'CANCELLED' } });
    await audit({ adminId, action: 'MEMBERSHIP_CANCELLED', entityType: 'Membership', entityId: id, summary: `${m.membershipReference}: ${r}` }, tx);
  });
}

export async function correctMembership(id: string, input: unknown, adminId: string) {
  const settings = await getSettings();
  const v = z.object({ startDate: z.string().refine(isValidISODate, 'Invalid date').optional(), details: customerDetailsSchema(settings.formFields).optional() }).parse(input);
  await writeTx(async (tx) => {
    const m = await tx.membership.findUnique({ where: { id } });
    if (!m) throw notFound('Membership');
    const changes: string[] = [];
    if (v.startDate && v.startDate !== m.startDate) {
      const snap = parseSnapshot(m.planSnapshot);
      if (!snap) throw new AppError('Plan snapshot missing; cannot recalculate.', 500);
      const expiry = snapshotExpiry(v.startDate, snap);
      const status = m.membershipStatus === 'EXPIRED' && expiry >= todayISO() ? 'ACTIVE' : m.membershipStatus;
      await tx.membership.update({ where: { id }, data: { startDate: v.startDate, expiryDate: expiry, membershipStatus: status } });
      changes.push(`start ${m.startDate} → ${v.startDate}, expiry → ${expiry}`);
    }
    if (v.details) {
      await updateCustomerDetails(tx, m.customerId, v.details);
      changes.push('customer details corrected');
    }
    await audit({ adminId, action: 'MEMBERSHIP_CORRECTED', entityType: 'Membership', entityId: id, summary: `${m.membershipReference}: ${changes.join('; ') || 'no changes'}` }, tx);
  });
}

/**
 * Staff-assisted conversion of an enquiry into a registration. Requires that the
 * customer has already accepted the current terms (at the kiosk); otherwise staff
 * should ask the customer to continue at the kiosk with "Already Enquired".
 */
export async function convertEnquiryByStaff(enquiryId: string, input: unknown, adminId: string) {
  const settings = await getSettings();
  const v = z.object({ planId: z.string().min(1), startDate: z.string().refine(isValidISODate, 'Invalid start date') }).parse(input);
  const terms = await getUsableTerms();
  if (!terms) throw new AppError('Publish the official terms and conditions before creating registrations.', 409, 'TERMS_NOT_CONFIGURED');
  if (v.startDate < todayISO()) throw new AppError('The start date cannot be in the past.', 422);
  return writeTx(async (tx) => {
    const e = await tx.enquiry.findUnique({ where: { id: enquiryId }, include: { customer: true } });
    if (!e) throw notFound('Enquiry');
    if (['CONVERTED', 'CLOSED'].includes(e.status) || e.archivedAt) throw new AppError('This enquiry cannot be converted.', 409);
    const open = await tx.membership.findFirst({ where: { enquiryId, membershipStatus: { in: ['PENDING_PAYMENT', 'AWAITING_VERIFICATION'] } } });
    if (open) throw new AppError(`Registration ${open.membershipReference} is already open for this enquiry.`, 409);
    const t = await needsTermsAcceptance(e.customerId, tx);
    if (t.required) throw new AppError('This customer has not accepted the current terms. Ask them to continue at the kiosk using "Already Enquired".', 409, 'TERMS_REQUIRED');
    const { guardianRequired } = checkAge(e.customer.dateOfBirth ?? undefined, settings);
    if (guardianRequired) throw new AppError('Guardian consent is required for this customer. Ask them to complete registration at the kiosk with their guardian.', 409, 'GUARDIAN_REQUIRED');
    const m = await createMembershipRecord({ tx, settings, customerId: e.customerId, enquiryId, planId: v.planId, startDate: v.startDate });
    await tx.enquiry.update({ where: { id: enquiryId }, data: { status: 'READY' } });
    await audit({ adminId, action: 'ENQUIRY_CONVERTED_BY_STAFF', entityType: 'Membership', entityId: m.id, summary: `${e.enquiryReference} → ${m.membershipReference} (pending payment)` }, tx);
    return m;
  });
}

/** Mark ACTIVE memberships past their expiry date as EXPIRED. Safe to run repeatedly. */
export async function expireMemberships(): Promise<number> {
  const res = await prisma.membership.updateMany({ where: { membershipStatus: 'ACTIVE', expiryDate: { lt: todayISO() } }, data: { membershipStatus: 'EXPIRED' } });
  return res.count;
}

export const membershipListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum([...MEMBERSHIP_STATUSES, 'ALL']).optional(),
  planId: z.string().optional(),
  sort: z.enum(['createdAt', 'startDate', 'expiryDate', 'name']).default('createdAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
});

export async function listMemberships(raw: Record<string, string | undefined>) {
  await expireMemberships();
  const v = membershipListQuery.parse(raw);
  const pageSize = 20;
  const where: Prisma.MembershipWhereInput = {};
  if (v.status && v.status !== 'ALL') where.membershipStatus = v.status;
  if (v.planId) where.planId = v.planId;
  if (v.q) {
    const digits = v.q.replace(/\D/g, '');
    where.OR = [
      { membershipReference: { contains: v.q.toUpperCase() } },
      { customer: { fullName: { contains: v.q, mode: 'insensitive' } } },
      ...(digits.length >= 4 ? [{ customer: { normalizedPhone: { contains: digits } } }] : []),
    ];
  }
  const orderBy: Prisma.MembershipOrderByWithRelationInput = v.sort === 'name' ? { customer: { fullName: v.dir } } : { [v.sort]: v.dir };
  const [total, rows] = await Promise.all([
    prisma.membership.count({ where }),
    prisma.membership.findMany({ where, orderBy, skip: (v.page - 1) * pageSize, take: pageSize, include: { customer: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } } }),
  ]);
  return { total, page: v.page, pageSize, rows, query: v };
}

export async function getMembership(id: string) {
  const m = await prisma.membership.findUnique({
    where: { id },
    include: {
      customer: true,
      enquiry: true,
      payments: { orderBy: { createdAt: 'desc' }, include: { verifiedBy: true } },
      termsAcceptances: { include: { termsVersion: true }, orderBy: { acceptedAt: 'desc' } },
      documents: { orderBy: { generatedAt: 'desc' } },
      notes: { include: { createdBy: true }, orderBy: { createdAt: 'desc' } },
    },
  });
  if (!m) throw notFound('Membership');
  return m;
}

export async function listPaymentQueue(status: 'AWAITING_VERIFICATION' | 'PENDING' | 'REJECTED' | 'VERIFIED') {
  return prisma.payment.findMany({
    where: { status },
    orderBy: status === 'VERIFIED' ? { verifiedAt: 'desc' } : { createdAt: 'asc' },
    take: 100,
    include: { membership: { include: { customer: true } }, verifiedBy: true },
  });
}
