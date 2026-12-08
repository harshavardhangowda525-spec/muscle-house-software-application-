import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma, writeTx } from '../db';
import { audit } from '../audit';
import { AppError, notFound } from '../errors';
import { getSettings } from '../settings';
import { nextReference, REFERENCE_PATTERN } from '../references';
import { rateLimit } from '../rateLimit';
import { issueKioskToken } from '../tokens';
import { createCustomer, updateCustomerDetails } from './customers';
import { getActiveTerms, getUsableTerms, needsTermsAcceptance, recordAcceptance } from './terms';
import { customerDetailsSchema, enquiryContactSchema, stripDisabled } from '@/lib/customer-schema';
import { normalizePhone, isValidMobile } from '@/lib/phone';
import { toPlanDTO, snapshotOf, parseSnapshot } from '@/lib/plan';

export const ENQUIRY_STATUSES = ['NEW', 'INTERESTED', 'FOLLOW_UP', 'READY', 'CONVERTED', 'CLOSED'] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

const submissionKey = z.string().regex(/^[A-Za-z0-9-]{16,64}$/);

export async function createKioskEnquiry(input: unknown) {
  const settings = await getSettings();
  const schema = z.object({
    details: enquiryContactSchema,
    planId: z.string().min(1).nullable().optional(),
    wantsPersonalTraining: z.boolean({ required_error: 'Tell us if you would like personal training', invalid_type_error: 'Tell us if you would like personal training' }),
    leadSource: z.string().trim().max(40).optional().transform((v) => (v ? v : undefined)),
    comments: z.string().trim().max(500, 'Please keep this under 500 characters').optional().transform((v) => (v ? v : undefined)),
    acceptTerms: z.boolean().default(false),
    termsVersionId: z.string().nullable().optional(),
    submissionKey,
  });
  const v = schema.parse(input);
  const details = { ...v.details, gender: settings.formFields.gender.enabled ? v.details.gender : undefined };

  const existing = await prisma.enquiry.findUnique({ where: { submissionKey: v.submissionKey }, include: { customer: true } });
  if (existing) return { enquiryReference: existing.enquiryReference, firstName: existing.customer.fullName.split(' ')[0], enquiryId: existing.id, duplicateSubmission: true };

  const terms = await getActiveTerms();
  // Whenever terms are published, an enquiry can only be saved after the customer accepts them.
  if (terms && !v.acceptTerms) throw new AppError('Please read and accept the gym terms and conditions to continue.', 422, 'TERMS_REQUIRED');
  if (terms && v.termsVersionId !== terms.id) throw new AppError('The gym terms were updated while you were reading. Please review the latest version.', 409, 'TERMS_CHANGED');
  if (!terms && settings.enquiry.requireTermsAcceptance) {
    throw new AppError('Enquiries are paused until the gym publishes its terms. Please ask at reception.', 409, 'TERMS_NOT_CONFIGURED');
  }

  const result = await writeTx(async (tx) => {
    let snapshot: string | null = null;
    let planId: string | null = null;
    if (v.planId) {
      const plan = await tx.membershipPlan.findFirst({ where: { id: v.planId, isActive: true } });
      if (!plan) throw new AppError('That membership plan is no longer available. Please choose another.', 409, 'PLAN_UNAVAILABLE');
      planId = plan.id;
      snapshot = JSON.stringify(snapshotOf(toPlanDTO(plan)));
    }
    const customer = await createCustomer(tx, details);
    const ref = await nextReference(tx, 'ENQ', settings.referencePrefix);
    const enquiry = await tx.enquiry.create({
      data: {
        enquiryReference: ref, customerId: customer.id, interestedPlanId: planId, interestedPlanSnapshot: snapshot, status: 'NEW', source: 'KIOSK', submissionKey: v.submissionKey,
        leadSource: v.leadSource ?? null, wantsPersonalTraining: v.wantsPersonalTraining, comments: v.comments ?? null,
      },
    });
    if (terms && v.termsVersionId) {
      await recordAcceptance(tx, { customerId: customer.id, termsVersionId: v.termsVersionId, context: 'ENQUIRY', enquiryId: enquiry.id });
    }
    await audit({ action: 'ENQUIRY_CREATED', entityType: 'Enquiry', entityId: enquiry.id, summary: `${ref} via kiosk` }, tx);
    return { enquiryReference: ref, firstName: customer.fullName.split(' ')[0], enquiryId: enquiry.id, duplicateSubmission: false };
  });
  return result;
}

const OPEN_MEMBERSHIP = ['PENDING_PAYMENT', 'AWAITING_VERIFICATION'];

/**
 * Returning customer ("Already enquired?"): the customer enters EITHER their mobile
 * number OR their reference, as the gym owner asked. Attempts are rate limited per
 * device and per number/reference, and failures are indistinguishable. Only the
 * details needed to continue are returned.
 */
export async function lookupForContinuation(input: unknown, ip: string) {
  const v = z.object({ phone: z.string().max(20).optional(), reference: z.string().max(40).optional() }).parse(input);
  const phone = v.phone ? normalizePhone(v.phone) : '';
  const reference = (v.reference ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const deviceLimit = rateLimit(`lookup-ip:${ip}`, 8, 15 * 60 * 1000);
  const keyLimit = rateLimit(`lookup-key:${phone || reference}`, 5, 60 * 60 * 1000);
  if (!deviceLimit.ok || !keyLimit.ok) {
    throw new AppError('Too many attempts. For your security, please ask reception to help you continue.', 429, 'RATE_LIMITED');
  }
  const generic = new AppError('We could not find a match. Check your mobile number or reference, or ask reception for help.', 404, 'NO_MATCH');

  if (reference) {
    if (!REFERENCE_PATTERN.test(reference)) throw generic;
    if (phone && !isValidMobile(phone)) throw generic;
    if (reference.includes('-ENQ-')) {
      const enquiry = await prisma.enquiry.findUnique({ where: { enquiryReference: reference }, include: { customer: true } });
      if (!enquiry || enquiry.archivedAt || enquiry.customer.archivedAt) throw generic;
      if (phone && enquiry.customer.normalizedPhone !== phone) throw generic;
      return continueEnquiry(enquiry);
    }
    const m = await prisma.membership.findUnique({ where: { membershipReference: reference }, include: { customer: true } });
    if (!m || m.customer.archivedAt) throw generic;
    if (phone && m.customer.normalizedPhone !== phone) throw generic;
    if (!OPEN_MEMBERSHIP.includes(m.membershipStatus)) {
      throw new AppError('This registration needs no further action at the kiosk. Please ask reception if you need help.', 409, 'NOTHING_TO_CONTINUE');
    }
    return membershipContinuation(m.id);
  }

  if (!isValidMobile(phone)) throw generic;
  // Mobile only: an unpaid registration comes first, then the newest open enquiry.
  const open = await prisma.membership.findFirst({
    where: { membershipStatus: { in: OPEN_MEMBERSHIP }, customer: { normalizedPhone: phone, archivedAt: null } },
    orderBy: { createdAt: 'desc' },
  });
  if (open) return membershipContinuation(open.id);
  const enquiry = await prisma.enquiry.findFirst({
    where: { archivedAt: null, status: { notIn: ['CLOSED', 'CONVERTED'] }, customer: { normalizedPhone: phone, archivedAt: null } },
    orderBy: { createdAt: 'desc' }, include: { customer: true },
  });
  if (!enquiry) throw generic;
  return continueEnquiry(enquiry);
}

async function continueEnquiry(enquiry: { id: string; status: string }) {
  if (enquiry.status === 'CLOSED') throw new AppError('This enquiry has been closed. Please ask reception to help you.', 409, 'ENQUIRY_CLOSED');
  // An enquiry that already has an open registration continues to that registration's payment.
  const open = await prisma.membership.findFirst({ where: { enquiryId: enquiry.id, membershipStatus: { in: OPEN_MEMBERSHIP } }, orderBy: { createdAt: 'desc' } });
  if (open) return membershipContinuation(open.id);
  if (enquiry.status === 'CONVERTED') throw new AppError('This enquiry is already a membership. Please ask reception if you need help.', 409, 'ALREADY_CONVERTED');
  return enquiryContinuation(enquiry.id);
}

async function enquiryContinuation(enquiryId: string) {
  const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: enquiryId }, include: { customer: true, interestedPlan: true } });
  const terms = await needsTermsAcceptance(e.customerId);
  const snap = parseSnapshot(e.interestedPlanSnapshot);
  const current = e.interestedPlan && e.interestedPlan.isActive ? toPlanDTO(e.interestedPlan) : null;
  return {
    kind: 'enquiry' as const,
    token: issueKioskToken('enquiry', e.id),
    enquiryReference: e.enquiryReference,
    firstName: e.customer.fullName.split(' ')[0],
    // Only what is needed to continue; shown to the verified customer for confirmation.
    details: {
      fullName: e.customer.fullName,
      phone: e.customer.normalizedPhone,
      gender: e.customer.gender ?? '',
      emergencyContactRelation: e.customer.emergencyContactRelation ?? '',
      email: e.customer.email ?? '',
      dateOfBirth: e.customer.dateOfBirth ?? '',
      address: e.customer.address ?? '',
      emergencyContactName: e.customer.emergencyContactName ?? '',
      emergencyContactPhone: (e.customer.emergencyContactPhone ?? '').replace(/\D/g, ''),
    },
    interestedPlanId: current?.id ?? null,
    wantsPersonalTraining: e.wantsPersonalTraining ?? false,
    previousPrice: snap ? { planName: snap.name, payablePaise: snap.breakdown.payableAmountPaise } : null,
    currentPrice: current ? { planName: current.name, payablePaise: current.breakdown.payableAmountPaise } : null,
    planNoLongerAvailable: !!e.interestedPlanId && !current,
    termsAcceptanceRequired: terms.required,
    termsReason: terms.reason,
  };
}

async function membershipContinuation(membershipId: string) {
  const m = await prisma.membership.findUniqueOrThrow({ where: { id: membershipId }, include: { customer: true } });
  return {
    kind: 'membership' as const,
    token: issueKioskToken('membership', m.id),
    membershipReference: m.membershipReference,
    firstName: m.customer.fullName.split(' ')[0],
    status: m.membershipStatus,
  };
}

/** Kiosk: verified customer updates their details while continuing an enquiry. */
export async function updateDetailsFromKiosk(enquiryId: string, rawDetails: unknown) {
  const settings = await getSettings();
  const details = stripDisabled(customerDetailsSchema(settings.formFields).parse(rawDetails), settings.formFields);
  const e = await prisma.enquiry.findUnique({ where: { id: enquiryId } });
  if (!e) throw notFound('Enquiry');
  await writeTx(async (tx) => {
    await updateCustomerDetails(tx, e.customerId, details);
    await audit({ action: 'CUSTOMER_UPDATED_AT_KIOSK', entityType: 'Customer', entityId: e.customerId, summary: `Details confirmed while continuing ${e.enquiryReference}` }, tx);
  });
}

// ---------------- Admin ----------------

export const enquiryListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum([...ENQUIRY_STATUSES, 'ALL']).optional(),
  planId: z.string().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sort: z.enum(['createdAt', 'updatedAt', 'name', 'reference']).default('createdAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  archived: z.enum(['0', '1']).default('0'),
});

export async function listEnquiries(raw: Record<string, string | undefined>) {
  const v = enquiryListQuery.parse(raw);
  const pageSize = 20;
  const where: Prisma.EnquiryWhereInput = { archivedAt: v.archived === '1' ? { not: null } : null };
  if (v.status && v.status !== 'ALL') where.status = v.status;
  if (v.planId) where.interestedPlanId = v.planId;
  if (v.from || v.to) {
    where.createdAt = {};
    if (v.from) where.createdAt.gte = new Date(v.from + 'T00:00:00');
    if (v.to) where.createdAt.lte = new Date(v.to + 'T23:59:59.999');
  }
  if (v.q) {
    const digits = v.q.replace(/\D/g, '');
    where.OR = [
      { enquiryReference: { contains: v.q.toUpperCase() } },
      { customer: { fullName: { contains: v.q, mode: 'insensitive' } } },
      ...(digits.length >= 4 ? [{ customer: { normalizedPhone: { contains: digits } } }] : []),
    ];
  }
  const orderBy: Prisma.EnquiryOrderByWithRelationInput =
    v.sort === 'name' ? { customer: { fullName: v.dir } } : v.sort === 'reference' ? { enquiryReference: v.dir } : { [v.sort]: v.dir };
  const [total, rows] = await Promise.all([
    prisma.enquiry.count({ where }),
    prisma.enquiry.findMany({ where, orderBy, skip: (v.page - 1) * pageSize, take: pageSize, include: { customer: true, interestedPlan: true } }),
  ]);
  return { total, page: v.page, pageSize, rows, query: v };
}

export async function getEnquiry(id: string) {
  const e = await prisma.enquiry.findUnique({
    where: { id },
    include: {
      customer: true,
      interestedPlan: true,
      memberships: { orderBy: { createdAt: 'desc' } },
      termsAcceptances: { include: { termsVersion: true }, orderBy: { acceptedAt: 'desc' } },
      documents: { orderBy: { generatedAt: 'desc' } },
      notes: { include: { createdBy: true }, orderBy: { createdAt: 'desc' } },
    },
  });
  if (!e) throw notFound('Enquiry');
  return e;
}

export async function setEnquiryStatus(id: string, status: string, adminId: string) {
  const s = z.enum(ENQUIRY_STATUSES).parse(status);
  const e = await prisma.enquiry.findUnique({ where: { id } });
  if (!e) throw notFound('Enquiry');
  if (s === 'CONVERTED') throw new AppError('Enquiries become Converted automatically once a linked membership payment is verified.', 409);
  if (e.status === 'CONVERTED') throw new AppError('This enquiry has already been converted.', 409);
  await prisma.enquiry.update({ where: { id }, data: { status: s } });
  await audit({ adminId, action: 'ENQUIRY_STATUS_CHANGED', entityType: 'Enquiry', entityId: id, summary: `${e.status} → ${s}` });
}

export async function addNote(target: { enquiryId?: string; membershipId?: string; customerId?: string }, note: string, adminId: string) {
  const text = z.string().trim().min(1).max(2000).parse(note);
  let customerId = target.customerId;
  if (target.enquiryId) customerId = (await prisma.enquiry.findUnique({ where: { id: target.enquiryId } }))?.customerId;
  if (target.membershipId) customerId = (await prisma.membership.findUnique({ where: { id: target.membershipId } }))?.customerId;
  if (!customerId) throw notFound('Record');
  const n = await prisma.staffNote.create({ data: { customerId, enquiryId: target.enquiryId, membershipId: target.membershipId, note: text, createdById: adminId } });
  await audit({ adminId, action: 'NOTE_ADDED', entityType: target.enquiryId ? 'Enquiry' : target.membershipId ? 'Membership' : 'Customer', entityId: target.enquiryId ?? target.membershipId ?? customerId });
  return n;
}

export async function setEnquiryArchived(id: string, archived: boolean, adminId: string) {
  const e = await prisma.enquiry.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } }).catch(() => { throw notFound('Enquiry'); });
  await audit({ adminId, action: archived ? 'ENQUIRY_ARCHIVED' : 'ENQUIRY_UNARCHIVED', entityType: 'Enquiry', entityId: id, summary: e.enquiryReference });
}

export async function updateEnquiryCustomer(id: string, rawDetails: unknown, adminId: string) {
  const settings = await getSettings();
  // Staff may record any configured field even if it is optional on the kiosk.
  const details = customerDetailsSchema(settings.formFields).parse(rawDetails);
  const e = await prisma.enquiry.findUnique({ where: { id } });
  if (!e) throw notFound('Enquiry');
  await writeTx(async (tx) => {
    await updateCustomerDetails(tx, e.customerId, details);
    await audit({ adminId, action: 'CUSTOMER_UPDATED', entityType: 'Customer', entityId: e.customerId, summary: `Edited from enquiry ${e.enquiryReference}` }, tx);
  });
}

export async function setInterestedPlan(id: string, planId: string | null, adminId: string) {
  const e = await prisma.enquiry.findUnique({ where: { id } });
  if (!e) throw notFound('Enquiry');
  let snapshot: string | null = null;
  if (planId) {
    const p = await prisma.membershipPlan.findUnique({ where: { id: planId } });
    if (!p) throw notFound('Plan');
    snapshot = JSON.stringify(snapshotOf(toPlanDTO(p)));
  }
  await prisma.enquiry.update({ where: { id }, data: { interestedPlanId: planId, interestedPlanSnapshot: snapshot } });
  await audit({ adminId, action: 'ENQUIRY_PLAN_CHANGED', entityType: 'Enquiry', entityId: id });
}
