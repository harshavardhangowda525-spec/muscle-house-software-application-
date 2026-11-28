import { prisma, writeTx } from '../db';
import { audit } from '../audit';
import { getSettings } from '../settings';

/**
 * Data-retention: anonymise customers whose ONLY history is closed/archived
 * enquiries older than the configured retention period. Customers with any
 * membership are never touched. Run manually by the owner (with confirmation).
 */
export async function previewRetention() {
  const s = await getSettings();
  const cutoff = new Date(Date.now() - s.retention.closedEnquiryRetentionDays * 86400000);
  const customers = await prisma.customer.findMany({
    where: {
      fullName: { not: 'Removed (retention)' },
      memberships: { none: {} },
      enquiries: { every: { OR: [{ status: 'CLOSED' }, { archivedAt: { not: null } }], updatedAt: { lt: cutoff } }, some: {} },
    },
    select: { id: true },
  });
  return { count: customers.length, ids: customers.map((c) => c.id), cutoff };
}

export async function applyRetention(adminId: string) {
  const { ids, cutoff } = await previewRetention();
  if (!ids.length) return 0;
  await writeTx(async (tx) => {
    await tx.customer.updateMany({
      where: { id: { in: ids } },
      data: { fullName: 'Removed (retention)', phone: '', normalizedPhone: '', email: null, dateOfBirth: null, address: null, emergencyContactName: null, emergencyContactPhone: null, extraFields: null, archivedAt: new Date(), possibleDuplicate: false },
    });
    await tx.staffNote.deleteMany({ where: { customerId: { in: ids } } });
    await audit({ adminId, action: 'RETENTION_APPLIED', entityType: 'Customer', summary: `${ids.length} enquiry-only customers anonymised (inactive before ${cutoff.toISOString().slice(0, 10)})` }, tx);
  });
  return ids.length;
}
