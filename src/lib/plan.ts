import { computeBreakdown, type PriceBreakdown } from './money';
import type { DurationUnit } from './dates';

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
  category: 'MEMBERSHIP' | 'PERSONAL_TRAINING';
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
  breakdown: PriceBreakdown;
  capturedAt: string;
}

function arr(s: string): string[] {
  try { const v = JSON.parse(s); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}

export function toPlanDTO(p: {
  id: string; name: string; description: string; duration: number; durationUnit: string; originalPricePaise: number; finalPricePaise: number;
  registrationFeePaise: number; taxBasisPoints: number; facilities: string; services: string; benefits: string; isActive: boolean; isFeatured: boolean; displayOrder: number;
  category?: string;
}): PlanDTO {
  return {
    id: p.id, name: p.name, description: p.description, duration: p.duration, durationUnit: p.durationUnit as DurationUnit,
    originalPricePaise: p.originalPricePaise, finalPricePaise: p.finalPricePaise, registrationFeePaise: p.registrationFeePaise,
    taxBasisPoints: p.taxBasisPoints, facilities: arr(p.facilities), services: arr(p.services), benefits: arr(p.benefits),
    isActive: p.isActive, isFeatured: p.isFeatured, displayOrder: p.displayOrder,
    category: p.category === 'PERSONAL_TRAINING' ? 'PERSONAL_TRAINING' : 'MEMBERSHIP', breakdown: computeBreakdown(p),
  };
}

export function snapshotOf(p: PlanDTO): PlanSnapshot {
  return {
    planId: p.id, name: p.name, description: p.description, duration: p.duration, durationUnit: p.durationUnit,
    originalPricePaise: p.originalPricePaise, finalPricePaise: p.finalPricePaise, registrationFeePaise: p.registrationFeePaise,
    taxBasisPoints: p.taxBasisPoints, benefits: p.benefits, facilities: p.facilities, services: p.services,
    breakdown: p.breakdown, capturedAt: new Date().toISOString(),
  };
}

export function parseSnapshot(s: string | null | undefined): PlanSnapshot | null {
  if (!s) return null;
  try { return JSON.parse(s) as PlanSnapshot; } catch { return null; }
}
