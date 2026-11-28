import type { Tx } from './db';

/** Sequential, unique, human-friendly references: GYM-ENQ-2026-0001, GYM-MEM-2026-0001. */
export async function nextReference(tx: Tx, kind: 'ENQ' | 'MEM', prefix: string, year = new Date().getFullYear()): Promise<string> {
  const key = `${kind}-${year}`;
  const row = await tx.referenceCounter.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix}-${kind}-${year}-${row.value.toString().padStart(4, '0')}`;
}

export const REFERENCE_PATTERN = /^[A-Z0-9]{2,6}-(ENQ|MEM)-\d{4}-\d{4,6}$/;
