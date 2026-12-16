import { z } from 'zod';
import { prisma, writeBatch } from '../db';
import { audit } from '../audit';
import { notFound } from '../errors';
import { rupeesToPaise } from '@/lib/money';
import { toPlanDTO, type PlanDTO } from '@/lib/plan';

const money = z.union([z.string(), z.number()]).transform((v, ctx) => {
  try { return rupeesToPaise(v); } catch { ctx.addIssue({ code: 'custom', message: 'Enter a valid amount in rupees' }); return z.NEVER; }
});
const list = z.array(z.string().trim().min(1).max(120)).max(20);

export const planInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300).default(''),
  duration: z.coerce.number().int().min(1).max(120),
  durationUnit: z.enum(['DAYS', 'WEEKS', 'MONTHS', 'YEARS']),
  originalPrice: money,
  finalPrice: money,
  registrationFee: money.default('0'),
  taxPercent: z.coerce.number().min(0).max(50).default(0),
  facilities: list.default([]),
  services: list.default([]),
  benefits: list.default([]),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  category: z.enum(['MEMBERSHIP', 'PERSONAL_TRAINING']).default('MEMBERSHIP'),
  badge: z.string().trim().max(40).default(''),
  sessions: z.union([z.coerce.number().int().min(1).max(500), z.literal(''), z.null()]).optional().transform((v) => (typeof v === 'number' ? v : null)),
  conditions: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
}).refine((v) => v.finalPrice > 0, { message: 'Final price must be more than zero', path: ['finalPrice'] })
  .refine((v) => v.finalPrice <= v.originalPrice || v.originalPrice === 0, { message: 'Discounted price cannot exceed the original price', path: ['finalPrice'] });

export type PlanInput = z.input<typeof planInputSchema>;

function toData(v: z.output<typeof planInputSchema>) {
  return {
    name: v.name, description: v.description, duration: v.duration, durationUnit: v.durationUnit,
    originalPricePaise: v.originalPrice === 0 ? v.finalPrice : v.originalPrice, finalPricePaise: v.finalPrice,
    registrationFeePaise: v.registrationFee, taxBasisPoints: Math.round(v.taxPercent * 100),
    facilities: JSON.stringify(v.facilities), services: JSON.stringify(v.services), benefits: JSON.stringify(v.benefits),
    isActive: v.isActive, isFeatured: v.isFeatured,
    category: v.category, badge: v.badge, sessions: v.category === 'PERSONAL_TRAINING' ? v.sessions : null, conditions: JSON.stringify(v.conditions),
  };
}

export async function listActivePlans(): Promise<PlanDTO[]> {
  const rows = await prisma.membershipPlan.findMany({ where: { isActive: true }, orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }] });
  return rows.map(toPlanDTO);
}

export async function listAllPlans() {
  const rows = await prisma.membershipPlan.findMany({
    orderBy: [{ isActive: 'desc' }, { displayOrder: 'asc' }, { createdAt: 'asc' }],
    include: { _count: { select: { memberships: true, enquiries: true } } },
  });
  return rows.map((r) => ({ ...toPlanDTO(r), membershipCount: r._count.memberships, enquiryCount: r._count.enquiries }));
}

export async function getPlan(id: string): Promise<PlanDTO> {
  const p = await prisma.membershipPlan.findUnique({ where: { id } });
  if (!p) throw notFound('Plan');
  return toPlanDTO(p);
}

export async function createPlan(input: unknown, adminId: string): Promise<PlanDTO> {
  const v = planInputSchema.parse(input);
  const max = await prisma.membershipPlan.aggregate({ _max: { displayOrder: true } });
  const p = await prisma.membershipPlan.create({ data: { ...toData(v), displayOrder: (max._max.displayOrder ?? 0) + 1 } });
  await audit({ adminId, action: 'PLAN_CREATED', entityType: 'MembershipPlan', entityId: p.id, summary: `${p.name} at ${p.finalPricePaise} paise` });
  return toPlanDTO(p);
}

export async function updatePlan(id: string, input: unknown, adminId: string): Promise<PlanDTO> {
  const before = await prisma.membershipPlan.findUnique({ where: { id } });
  if (!before) throw notFound('Plan');
  const v = planInputSchema.parse(input);
  const p = await prisma.membershipPlan.update({ where: { id }, data: toData(v) });
  const changes: string[] = [];
  if (before.finalPricePaise !== p.finalPricePaise) changes.push(`final price ${before.finalPricePaise} → ${p.finalPricePaise} paise`);
  if (before.isActive !== p.isActive) changes.push(p.isActive ? 'activated' : 'deactivated');
  if (before.name !== p.name) changes.push(`renamed ${before.name} → ${p.name}`);
  await audit({ adminId, action: 'PLAN_UPDATED', entityType: 'MembershipPlan', entityId: id, summary: changes.join('; ') || 'details updated' });
  return toPlanDTO(p);
}

export async function setPlanActive(id: string, isActive: boolean, adminId: string) {
  const p = await prisma.membershipPlan.update({ where: { id }, data: { isActive } }).catch(() => { throw notFound('Plan'); });
  await audit({ adminId, action: isActive ? 'PLAN_ACTIVATED' : 'PLAN_DEACTIVATED', entityType: 'MembershipPlan', entityId: id, summary: p.name });
  return toPlanDTO(p);
}

export async function reorderPlans(ids: string[], adminId: string) {
  const parsed = z.array(z.string().min(1)).max(100).parse(ids);
  await writeBatch(parsed.map((id, i) => prisma.membershipPlan.update({ where: { id }, data: { displayOrder: i + 1 } })));
  await audit({ adminId, action: 'PLANS_REORDERED', entityType: 'MembershipPlan', summary: `${parsed.length} plans` });
}
