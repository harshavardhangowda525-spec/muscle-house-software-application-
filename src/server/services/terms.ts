import { z } from 'zod';
import { prisma, type Tx, writeTx } from '../db';
import { audit } from '../audit';
import { AppError, notFound } from '../errors';
import { isValidISODate } from '@/lib/dates';
import { getSettings } from '../settings';

export const termsDraftSchema = z.object({
  version: z.string().trim().regex(/^[A-Za-z0-9._-]{1,20}$/, 'Use a short version label such as 1.0 or 2026-01'),
  title: z.string().trim().min(1).max(120).default('Terms and Conditions'),
  content: z.string().trim().min(20, 'Terms content is too short').max(200_000),
  effectiveDate: z.string().refine(isValidISODate, 'Enter a valid date'),
  isMaterialChange: z.boolean().default(true),
});

export async function getActiveTerms(tx: Tx = prisma) {
  return tx.termsVersion.findFirst({ where: { isActive: true, status: 'PUBLISHED' } });
}

/**
 * Terms usable for a binding registration: an active published version that is
 * not demo text (demo text is only accepted while the installation is in demo mode).
 */
export async function getUsableTerms(tx: Tx = prisma) {
  const t = await getActiveTerms(tx);
  if (!t) return null;
  if (t.isDemo) {
    const s = await getSettings();
    if (!s.demoMode) return null;
  }
  return t;
}

/** Does this customer need to (re-)accept the current terms? */
export async function needsTermsAcceptance(customerId: string, tx: Tx = prisma): Promise<{ required: boolean; reason: 'NONE' | 'NEVER_ACCEPTED' | 'UPDATED'; lastAcceptedVersion?: string }> {
  const active = await getActiveTerms(tx);
  if (!active) return { required: false, reason: 'NONE' };
  const last = await tx.termsAcceptance.findFirst({
    where: { customerId, acceptanceStatus: 'ACCEPTED' },
    orderBy: { acceptedAt: 'desc' },
    include: { termsVersion: true },
  });
  if (!last) return { required: true, reason: 'NEVER_ACCEPTED' };
  if (last.termsVersionId === active.id) return { required: false, reason: 'NONE', lastAcceptedVersion: last.termsVersion.version };
  if (!active.isMaterialChange) {
    // Non-material update: previous acceptance still stands only if it was the immediately preceding version or later chain of non-material updates.
    const between = await tx.termsVersion.count({
      where: { status: { in: ['PUBLISHED', 'RETIRED'] }, isMaterialChange: true, publishedAt: { gt: last.termsVersion.publishedAt ?? last.acceptedAt } },
    });
    if (between === 0) return { required: false, reason: 'NONE', lastAcceptedVersion: last.termsVersion.version };
  }
  return { required: true, reason: 'UPDATED', lastAcceptedVersion: last.termsVersion.version };
}

export async function recordAcceptance(tx: Tx, data: { customerId: string; termsVersionId: string; context: 'ENQUIRY' | 'REGISTRATION'; enquiryId?: string; membershipId?: string; guardianName?: string | null }) {
  const active = await getActiveTerms(tx);
  if (!active || active.id !== data.termsVersionId) {
    throw new AppError('The gym terms were updated while you were reading. Please review the latest version.', 409, 'TERMS_CHANGED');
  }
  await tx.termsAcceptance.updateMany({ where: { customerId: data.customerId, acceptanceStatus: 'ACCEPTED', termsVersionId: { not: data.termsVersionId } }, data: { acceptanceStatus: 'SUPERSEDED' } });
  return tx.termsAcceptance.create({
    data: {
      customerId: data.customerId, termsVersionId: data.termsVersionId, context: data.context,
      enquiryId: data.enquiryId, membershipId: data.membershipId, guardianName: data.guardianName ?? null,
    },
  });
}

export async function listTerms() {
  return prisma.termsVersion.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { acceptances: true } } } });
}

export async function createDraft(input: unknown, adminId: string) {
  const v = termsDraftSchema.parse(input);
  const exists = await prisma.termsVersion.findUnique({ where: { version: v.version } });
  if (exists) throw new AppError('That version label is already used. Choose a new one.', 409);
  const t = await prisma.termsVersion.create({ data: { ...v, status: 'DRAFT', createdById: adminId } });
  await audit({ adminId, action: 'TERMS_DRAFT_CREATED', entityType: 'TermsVersion', entityId: t.id, summary: `Version ${t.version}` });
  return t;
}

export async function updateDraft(id: string, input: unknown, adminId: string) {
  const t = await prisma.termsVersion.findUnique({ where: { id } });
  if (!t) throw notFound('Terms version');
  if (t.status !== 'DRAFT') throw new AppError('Published terms cannot be edited. Create a new version instead.', 409);
  const v = termsDraftSchema.parse(input);
  if (v.version !== t.version && (await prisma.termsVersion.findUnique({ where: { version: v.version } }))) {
    throw new AppError('That version label is already used.', 409);
  }
  const u = await prisma.termsVersion.update({ where: { id }, data: v });
  await audit({ adminId, action: 'TERMS_DRAFT_UPDATED', entityType: 'TermsVersion', entityId: id, summary: `Version ${u.version}` });
  return u;
}

export async function deleteDraft(id: string, adminId: string) {
  const t = await prisma.termsVersion.findUnique({ where: { id } });
  if (!t) throw notFound('Terms version');
  if (t.status !== 'DRAFT') throw new AppError('Only drafts can be deleted.', 409);
  await prisma.termsVersion.delete({ where: { id } });
  await audit({ adminId, action: 'TERMS_DRAFT_DELETED', entityType: 'TermsVersion', entityId: id, summary: `Version ${t.version}` });
}

export async function publishTerms(id: string, adminId: string) {
  const t = await prisma.termsVersion.findUnique({ where: { id } });
  if (!t) throw notFound('Terms version');
  if (t.status !== 'DRAFT') throw new AppError('This version is already published.', 409);
  const res = await writeTx(async (tx) => {
    await tx.termsVersion.updateMany({ where: { isActive: true }, data: { isActive: false, status: 'RETIRED' } });
    return tx.termsVersion.update({ where: { id }, data: { status: 'PUBLISHED', isActive: true, publishedAt: new Date() } });
  });
  await audit({ adminId, action: 'TERMS_PUBLISHED', entityType: 'TermsVersion', entityId: id, summary: `Version ${t.version}${t.isMaterialChange ? ' (material change — customers must re-accept)' : ''}` });
  return res;
}
