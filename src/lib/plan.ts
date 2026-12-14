import { computeBreakdown, type PriceBreakdown } from './money';
import { computeExpiry, type DurationUnit } from './dates';

export const PLAN_CATEGORIES = ['MEMBERSHIP', 'PERSONAL_TRAINING'] as const;
export type PlanCategory = (typeof PLAN_CATEGORIES)[number];
export const CATEGORY_LABELS: Record<PlanCategory, string> = { MEMBERSHIP: 'Gym membership', PERSONAL_TRAINING: 'Personal training' };

export interface PlanDTO {
  id: string;
  name: string;
  description: string;
  duration: number;
  durationUnit: DurationUnit;
  originalPricePaise: number;
  finalPricePaise: number;
  registrationFeePaise: number;
  taxBasisPoints: number;
  facilities: string[];
  services: string[];
  benefits: string[];
  isActive: boolean;
  isFeatured: boolean;
  displayOrder: number;
  category: PlanCategory;
  badge: string;
  sessions: number | null;
  conditions: string[];
  breakdown: PriceBreakdown;
}

export interface PlanSnapshot {
  planId: string;
  name: string;
  description: string;
  duration: number;
  durationUnit: DurationUnit;
  originalPricePaise: number;
  finalPricePaise: number;
  registrationFeePaise: number;
  taxBasisPoints: number;
  benefits: string[];
  facilities: string[];
  services: string[];
  /** Absent on snapshots taken before personal-training packages existed. */
  category?: PlanCategory;
  sessions?: number | null;
  conditions?: string[];
  breakdown: PriceBreakdown;
  capturedAt: string;
  /** Packages bought together with this plan in one registration (e.g. personal training on top of a membership). */
  addOns?: PlanSnapshot[];
}

function arr(s: string): string[] {
  try { const v = JSON.parse(s); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}

export function toPlanDTO(p: {
  id: string; name: string; description: string; duration: number; durationUnit: string; originalPricePaise: number; finalPricePaise: number;
  registrationFeePaise: number; taxBasisPoints: number; facilities: string; services: string; benefits: string; isActive: boolean; isFeatured: boolean; displayOrder: number;
  category?: string; badge?: string; sessions?: number | null; conditions?: string;
}): PlanDTO {
  return {
    id: p.id, name: p.name, description: p.description, duration: p.duration, durationUnit: p.durationUnit as DurationUnit,
    originalPricePaise: p.originalPricePaise, finalPricePaise: p.finalPricePaise, registrationFeePaise: p.registrationFeePaise,
    taxBasisPoints: p.taxBasisPoints, facilities: arr(p.facilities), services: arr(p.services), benefits: arr(p.benefits),
    isActive: p.isActive, isFeatured: p.isFeatured, displayOrder: p.displayOrder,
    category: p.category === 'PERSONAL_TRAINING' ? 'PERSONAL_TRAINING' : 'MEMBERSHIP', badge: p.badge ?? '', sessions: p.sessions ?? null, conditions: arr(p.conditions ?? '[]'),
    breakdown: computeBreakdown(p),
  };
}

export function snapshotOf(p: PlanDTO): PlanSnapshot {
  return {
    planId: p.id, name: p.name, description: p.description, duration: p.duration, durationUnit: p.durationUnit,
    originalPricePaise: p.originalPricePaise, finalPricePaise: p.finalPricePaise, registrationFeePaise: p.registrationFeePaise,
    taxBasisPoints: p.taxBasisPoints, benefits: p.benefits, facilities: p.facilities, services: p.services,
    category: p.category, sessions: p.sessions, conditions: p.conditions,
    breakdown: p.breakdown, capturedAt: new Date().toISOString(),
  };
}

export function parseSnapshot(s: string | null | undefined): PlanSnapshot | null {
  if (!s) return null;
  try { return JSON.parse(s) as PlanSnapshot; } catch { return null; }
}

/** "3 Months + Standard PT" for a registration that bundles packages; otherwise the plan name. */
export function planTitle(s: Pick<PlanSnapshot, 'name' | 'addOns'> | null | undefined): string {
  if (!s) return '—';
  return [s.name, ...(s.addOns ?? []).map((a) => a.name)].join(' + ');
}

/** Last day covered by the plan and any add-on packages bought with it. */
export function snapshotExpiry(start: string, s: Pick<PlanSnapshot, 'duration' | 'durationUnit' | 'addOns'>): string {
  return [s, ...(s.addOns ?? [])].map((p) => computeExpiry(start, p.duration, p.durationUnit as DurationUnit)).sort().pop()!;
}
