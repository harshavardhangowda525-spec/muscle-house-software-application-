import fs from 'node:fs';
import path from 'node:path';
import { paths } from './env';

/** Operational log: error class/message + stack only — never request bodies or customer data. */
export function logError(e: unknown): void {
  const err = e instanceof Error ? e : new Error(String(e));
  const line = `${new Date().toISOString()} ERROR ${err.name}: ${err.message}\n${(err.stack || '').split('\n').slice(1, 6).join('\n')}\n`;
  console.error(line);
  try {
    fs.mkdirSync(paths.logs, { recursive: true });
    fs.appendFileSync(path.join(paths.logs, `gym-os-${new Date().toISOString().slice(0, 7)}.log`), line);
  } catch { /* ignore */ }
}

export function logInfo(msg: string): void {
  const line = `${new Date().toISOString()} INFO ${msg}\n`;
  console.log(line.trim());
  try {
    fs.mkdirSync(paths.logs, { recursive: true });
    fs.appendFileSync(path.join(paths.logs, `gym-os-${new Date().toISOString().slice(0, 7)}.log`), line);
  } catch { /* ignore */ }
}
