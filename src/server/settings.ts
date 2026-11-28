import { prisma } from './db';
import { DEFAULT_SETTINGS, settingsSchema, type AppSettings } from '@/lib/settings-schema';

const KEY = 'app';

function deepMerge<T>(base: T, over: unknown): T {
  if (over === null || typeof over !== 'object' || Array.isArray(over)) return (over === undefined ? base : (over as T));
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) && v && typeof v === 'object' && !Array.isArray(v) ? deepMerge(b, v) : v;
  }
  return out as T;
}

export async function getSettings(): Promise<AppSettings> {
  const row = await prisma.applicationSetting.findUnique({ where: { key: KEY } });
  if (!row) return structuredClone(DEFAULT_SETTINGS);
  let parsed: unknown = {};
  try { parsed = JSON.parse(row.value); } catch { parsed = {}; }
  const merged = deepMerge(structuredClone(DEFAULT_SETTINGS), parsed);
  const res = settingsSchema.safeParse(merged);
  return res.success ? res.data : structuredClone(DEFAULT_SETTINGS);
}

export async function saveSettings(next: AppSettings): Promise<AppSettings> {
  const valid = settingsSchema.parse(next);
  await prisma.applicationSetting.upsert({
    where: { key: KEY },
    create: { key: KEY, value: JSON.stringify(valid) },
    update: { value: JSON.stringify(valid) },
  });
  return valid;
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  return saveSettings(deepMerge(current, patch));
}
