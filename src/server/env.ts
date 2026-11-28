import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/** Absolute path of the persistent data directory (outside the build folders). */
export function dataDir(): string {
  return path.resolve(process.cwd(), process.env.GYM_OS_DATA_DIR || './gym-os-data');
}

export const paths = {
  get database() { return path.join(dataDir(), 'database'); },
  get dbFile() { return path.join(dataDir(), 'database', 'gym.sqlite'); },
  get documents() { return path.join(dataDir(), 'documents'); },
  get uploads() { return path.join(dataDir(), 'uploads'); },
  get backups() { return path.join(dataDir(), 'backups'); },
  get logs() { return path.join(dataDir(), 'logs'); },
  get config() { return path.join(dataDir(), 'config'); },
  get tmp() { return path.join(dataDir(), 'tmp'); },
};

export function ensureDataDirs(): void {
  for (const d of [
    paths.database, path.join(paths.documents, 'enquiries'), path.join(paths.documents, 'memberships'),
    path.join(paths.uploads, 'branding'), path.join(paths.uploads, 'payment-qr'), paths.backups, paths.logs, paths.config, paths.tmp,
  ]) fs.mkdirSync(d, { recursive: true });
}

let cachedSecret: Buffer | null = null;
/** Server-side secret used to sign kiosk continuation tokens. Generated on first run. */
export function sessionSecret(): Buffer {
  if (cachedSecret) return cachedSecret;
  ensureDataDirs();
  const file = path.join(paths.config, 'session.secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  cachedSecret = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'utf8');
  return cachedSecret;
}

/**
 * Resolve a path strictly inside a base directory. Throws on traversal attempts.
 */
export function safeJoin(base: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(base);
  const target = path.resolve(resolvedBase, ...segments);
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid path');
  }
  return target;
}
