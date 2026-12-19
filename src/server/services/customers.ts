import { prisma, type Tx, writeTx } from '../db';
import { audit } from '../audit';
import { AppError, notFound } from '../errors';
import { displayPhone } from '@/lib/phone';
import type { CustomerDetails } from '@/lib/customer-schema';

function toRow(d: Pick<CustomerDetails, 'fullName' | 'phone'> & Partial<CustomerDetails>) {
  return {
    fullName: d.fullName,
    phone: displayPhone(d.phone),
    normalizedPhone: d.phone,
    email: d.email ?? null,
    dateOfBirth: d.dateOfBirth ?? null,
    address: d.address ?? null,
    emergencyContactName: d.emergencyContactName ?? null,
    emergencyContactPhone: d.emergencyContactPhone ? displayPhone(d.emergencyContactPhone) : null,
    emergencyContactRelation: d.emergencyContactRelation ?? null,
    gender: d.gender ?? null,
  };
}

/**
 * Always creates a new customer from a kiosk submission. If another customer
 * already uses the same mobile number, the new record is flagged for staff review —
 * records are never merged automatically (families often share a number).
 */
export async function createCustomer(tx: Tx, d: Pick<CustomerDetails, 'fullName' | 'phone'> & Partial<CustomerDetails>) {
  const existing = await tx.customer.count({ where: { normalizedPhone: d.phone, archivedAt: null } });
  const c = await tx.customer.create({ data: { ...toRow(d), possibleDuplicate: existing > 0 } });
  if (existing > 0) {
    await tx.customer.updateMany({ where: { normalizedPhone: d.phone, id: { not: c.id }, duplicateResolvedAt: null }, data: { possibleDuplicate: true } });
  }
  return c;
}

export async function updateCustomerDetails(tx: Tx, id: string, d: CustomerDetails) {
  const before = await tx.customer.findUnique({ where: { id } });
  if (!before) throw notFound('Customer');
  const phoneChanged = before.normalizedPhone !== d.phone;
  const c = await tx.customer.update({ where: { id }, data: toRow(d) });
  if (phoneChanged) {
    const others = await tx.customer.count({ where: { normalizedPhone: d.phone, id: { not: id }, archivedAt: null } });
    if (others > 0) await tx.customer.update({ where: { id }, data: { possibleDuplicate: true, duplicateResolvedAt: null } });
  }
  return c;
}

export async function getCustomerWithHistory(id: string) {
  const c = await prisma.customer.findUnique({
    where: { id },
    include: {
      enquiries: { orderBy: { createdAt: 'desc' }, include: { interestedPlan: true } },
      memberships: { orderBy: { createdAt: 'desc' }, include: { payments: { orderBy: { createdAt: 'desc' } } } },
      termsAcceptances: { orderBy: { acceptedAt: 'desc' }, include: { termsVersion: true } },
      documents: { orderBy: { generatedAt: 'desc' } },
      notes: { orderBy: { createdAt: 'desc' }, include: { createdBy: true } },
    },
  });
  if (!c) throw notFound('Customer');
  const sameNumber = await prisma.customer.findMany({
    where: { normalizedPhone: c.normalizedPhone, id: { not: c.id } },
    select: { id: true, fullName: true, createdAt: true, archivedAt: true },
  });
  return { ...c, sameNumber };
}

/** Staff decision: these customers are genuinely different people sharing a number. */
export async function markDistinct(id: string, adminId: string) {
  const c = await prisma.customer.findUnique({ where: { id } });
  if (!c) throw notFound('Customer');
  await prisma.customer.updateMany({ where: { normalizedPhone: c.normalizedPhone }, data: { possibleDuplicate: false, duplicateResolvedAt: new Date() } });
  await audit({ adminId, action: 'DUPLICATE_MARKED_DISTINCT', entityType: 'Customer', entityId: id, summary: 'Customers sharing this mobile number confirmed as different people' });
}

/** Staff decision: move all history from `sourceId` onto `targetId` and archive the source record. */
export async function mergeCustomers(sourceId: string, targetId: string, adminId: string) {
  if (sourceId === targetId) throw new AppError('Choose two different customers to merge.');
  await writeTx(async (tx) => {
    const [s, t] = await Promise.all([tx.customer.findUnique({ where: { id: sourceId } }), tx.customer.findUnique({ where: { id: targetId } })]);
    if (!s || !t) throw notFound('Customer');
    if (s.normalizedPhone !== t.normalizedPhone) throw new AppError('Only customers with the same mobile number can be merged.');
    for (const model of ['enquiry', 'membership', 'termsAcceptance', 'document', 'staffNote'] as const) {
      const delegate = tx[model] as unknown as { updateMany: (a: { where: { customerId: string }; data: { customerId: string } }) => Promise<unknown> };
      await delegate.updateMany({ where: { customerId: sourceId }, data: { customerId: targetId } });
    }
    await tx.customer.update({ where: { id: sourceId }, data: { archivedAt: new Date(), possibleDuplicate: false, duplicateResolvedAt: new Date() } });
    const remaining = await tx.customer.count({ where: { normalizedPhone: t.normalizedPhone, archivedAt: null, id: { not: targetId } } });
    if (remaining === 0) await tx.customer.update({ where: { id: targetId }, data: { possibleDuplicate: false, duplicateResolvedAt: new Date() } });
    await audit({ adminId, action: 'CUSTOMERS_MERGED', entityType: 'Customer', entityId: targetId, summary: `Merged customer ${sourceId} into ${targetId}` }, tx);
  });
}
