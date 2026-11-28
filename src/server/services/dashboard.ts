import { prisma } from '../db';
import { addDays, todayISO, toISO } from '@/lib/dates';
import { expireMemberships } from './memberships';

function localDayKey(d: Date) { return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
function startOfLocalDay(iso: string) { return new Date(iso + 'T00:00:00'); }

export async function getDashboard(days = 30) {
  await expireMemberships();
  const today = todayISO();
  const fromIso = addDays(today, -(days - 1));
  const from = startOfLocalDay(fromIso);

  const [
    totalEnquiries, todaysEnquiries, totalMembers, activeMemberships, pendingPayment, awaitingVerification,
    convertedEnquiries, revenueAll, enquiriesRange, membershipsRange, verifiedRange, planGroups, recent, duplicates, expiringSoon,
  ] = await Promise.all([
    prisma.enquiry.count(),
    prisma.enquiry.count({ where: { createdAt: { gte: startOfLocalDay(today) } } }),
    prisma.customer.count({ where: { memberships: { some: {} }, archivedAt: null } }),
    prisma.membership.count({ where: { membershipStatus: 'ACTIVE' } }),
    prisma.membership.count({ where: { membershipStatus: 'PENDING_PAYMENT' } }),
    prisma.payment.count({ where: { status: 'AWAITING_VERIFICATION' } }),
    prisma.enquiry.count({ where: { status: 'CONVERTED' } }),
    prisma.payment.aggregate({ _sum: { amountPaise: true }, where: { status: 'VERIFIED', verifiedAt: { gte: from } } }),
    prisma.enquiry.findMany({ where: { createdAt: { gte: from } }, select: { createdAt: true } }),
    prisma.membership.findMany({ where: { createdAt: { gte: from } }, select: { createdAt: true } }),
    prisma.payment.findMany({ where: { status: 'VERIFIED', verifiedAt: { gte: from } }, select: { verifiedAt: true, amountPaise: true } }),
    prisma.membership.groupBy({ by: ['planId'], _count: { _all: true }, where: { membershipStatus: { not: 'CANCELLED' } } }),
    prisma.auditLog.findMany({
      where: { action: { in: ['ENQUIRY_CREATED', 'REGISTRATION_CREATED', 'PAYMENT_DECLARED', 'PAYMENT_VERIFIED', 'PAYMENT_REJECTED', 'MEMBERSHIP_CANCELLED', 'ENQUIRY_CONVERTED_BY_STAFF', 'PLAN_UPDATED', 'TERMS_PUBLISHED', 'BACKUP_CREATED', 'BACKUP_RESTORED'] } },
      orderBy: { timestamp: 'desc' }, take: 10,
    }),
    prisma.customer.count({ where: { possibleDuplicate: true, archivedAt: null } }),
    prisma.membership.count({ where: { membershipStatus: 'ACTIVE', expiryDate: { gte: today, lte: addDays(today, 7) } } }),
  ]);

  const series = Array.from({ length: days }, (_, i) => ({ date: addDays(fromIso, i), enquiries: 0, registrations: 0, revenuePaise: 0 }));
  const idx = new Map(series.map((s, i) => [s.date, i]));
  for (const e of enquiriesRange) { const i = idx.get(localDayKey(e.createdAt)); if (i !== undefined) series[i].enquiries++; }
  for (const m of membershipsRange) { const i = idx.get(localDayKey(m.createdAt)); if (i !== undefined) series[i].registrations++; }
  for (const p of verifiedRange) { if (!p.verifiedAt) continue; const i = idx.get(localDayKey(p.verifiedAt)); if (i !== undefined) series[i].revenuePaise += p.amountPaise; }

  const plans = await prisma.membershipPlan.findMany({ where: { id: { in: planGroups.map((g) => g.planId) } }, select: { id: true, name: true } });
  const popular = planGroups
    .map((g) => ({ name: plans.find((p) => p.id === g.planId)?.name ?? 'Unknown', count: g._count._all }))
    .sort((a, b) => b.count - a.count);

  return {
    days,
    kpis: {
      totalEnquiries, todaysEnquiries, totalMembers, activeMemberships, pendingPayment, awaitingVerification, convertedEnquiries,
      conversionRate: totalEnquiries ? Math.round((convertedEnquiries / totalEnquiries) * 100) : 0,
      verifiedRevenuePaise: revenueAll._sum.amountPaise ?? 0,
      duplicates, expiringSoon,
    },
    series,
    popular,
    recent,
  };
}
