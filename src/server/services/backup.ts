import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import AdmZip from 'adm-zip';
import { PrismaClient } from '@prisma/client';
import { prisma, resetDbConnection, ensureDbReady, withWriteLock } from '../db';
import { audit } from '../audit';
import { AppError } from '../errors';
import { paths, safeJoin, isCloudPreview } from '../env';
import { getSettings } from '../settings';
import { logError, logInfo } from '../log';

export type BackupKind = 'MANUAL' | 'AUTO' | 'SAFETY' | 'CLI' | 'UPLOADED';
const NAME_RE = /^gym-os-backup-\d{8}-\d{6}-(manual|auto|safety|cli|uploaded)(-\d+)?\.zip$/;
const FORMAT_VERSION = 1;

interface Manifest {
  format: number;
  app: 'infinity-gym-os';
  createdAt: string;
  kind: BackupKind;
  migrations: string[];
  files: Record<string, { sha256: string; size: number }>;
}

const sha256 = (buf: Buffer) => crypto.createHash('sha256').update(buf).digest('hex');
const stamp = (d = new Date()) => {
  const p = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

function walk(dir: string, base: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, base, out);
    else if (entry.isFile() && !entry.name.endsWith('.tmp')) out.push(path.relative(base, abs).split(path.sep).join('/'));
  }
  return out;
}

let busy = false;
async function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  if (busy) throw new AppError('Another backup or restore is in progress. Please wait.', 409);
  busy = true;
  try { return await fn(); } finally { busy = false; }
}

/**
 * Creates a consistent backup ZIP: SQLite snapshot via `VACUUM INTO` (safe during
 * concurrent writes), uploads, generated documents and application configuration.
 */
function assertLocal() {
  if (isCloudPreview()) throw new AppError('Backup and restore are part of the on-premises installation and are disabled in this cloud preview.', 403, 'CLOUD_PREVIEW');
}

export async function createBackup(kind: BackupKind, adminId?: string): Promise<{ fileName: string; size: number; externalCopy: string | null }> {
  assertLocal();
  return exclusive(() => createBackupUnlocked(kind, adminId));
}

async function createBackupUnlocked(kind: BackupKind, adminId?: string) {
  await ensureDbReady();
  fs.mkdirSync(paths.backups, { recursive: true });
  fs.mkdirSync(paths.tmp, { recursive: true });
  const snapshot = path.join(paths.tmp, `snapshot-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.sqlite`);
  try {
    await prisma.$executeRawUnsafe(`VACUUM INTO '${snapshot.replace(/'/g, "''")}'`);
    const migrations = (await prisma.$queryRawUnsafe<{ migration_name: string }[]>(
      'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name',
    ).catch(() => [])).map((r) => r.migration_name);

    const zip = new AdmZip();
    const manifest: Manifest = { format: FORMAT_VERSION, app: 'infinity-gym-os', createdAt: new Date().toISOString(), kind, migrations, files: {} };
    const add = (zipPath: string, buf: Buffer) => {
      zip.addFile(zipPath, buf);
      manifest.files[zipPath] = { sha256: sha256(buf), size: buf.length };
    };
    add('database/gym.sqlite', fs.readFileSync(snapshot));
    for (const rel of walk(paths.uploads, paths.uploads)) add('uploads/' + rel, fs.readFileSync(path.join(paths.uploads, rel)));
    for (const rel of walk(paths.documents, paths.documents)) add('documents/' + rel, fs.readFileSync(path.join(paths.documents, rel)));
    for (const rel of walk(paths.config, paths.config)) add('config/' + rel, fs.readFileSync(path.join(paths.config, rel)));
    const envFile = path.join(process.cwd(), '.env');
    if (fs.existsSync(envFile)) add('config/app.env', fs.readFileSync(envFile));
    zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));

    let fileName = `gym-os-backup-${stamp()}-${kind.toLowerCase()}.zip`;
    for (let i = 2; fs.existsSync(path.join(paths.backups, fileName)); i++) fileName = `gym-os-backup-${stamp()}-${kind.toLowerCase()}-${i}.zip`;
    const target = path.join(paths.backups, fileName);
    zip.writeZip(target + '.tmp');
    fs.renameSync(target + '.tmp', target);
    const size = fs.statSync(target).size;

    let externalCopy: string | null = null;
    const settings = await getSettings();
    if (settings.backup.externalDir) {
      try {
        const ext = path.resolve(settings.backup.externalDir);
        fs.mkdirSync(ext, { recursive: true });
        fs.copyFileSync(target, path.join(ext, fileName));
        externalCopy = path.join(ext, fileName);
      } catch (e) {
        logError(e);
        externalCopy = null;
      }
    }
    if (kind === 'AUTO') pruneAutoBackups(settings.backup.retainCount);
    await audit({ adminId, action: 'BACKUP_CREATED', entityType: 'Backup', entityId: fileName, summary: `${kind} · ${(size / 1024 / 1024).toFixed(1)} MB${externalCopy ? ' · copied to external location' : settings.backup.externalDir ? ' · EXTERNAL COPY FAILED' : ''}` });
    logInfo(`Backup created ${fileName}`);
    return { fileName, size, externalCopy };
  } finally {
    fs.rmSync(snapshot, { force: true });
  }
}

function pruneAutoBackups(keep: number) {
  const autos = listBackupFiles().filter((b) => b.kind === 'auto');
  for (const b of autos.slice(keep)) fs.rmSync(path.join(paths.backups, b.fileName), { force: true });
}

export function listBackupFiles() {
  if (!fs.existsSync(paths.backups)) return [];
  return fs.readdirSync(paths.backups)
    .filter((f) => NAME_RE.test(f))
    .map((f) => {
      const st = fs.statSync(path.join(paths.backups, f));
      const kind = (NAME_RE.exec(f)?.[1] ?? 'manual') as string;
      return { fileName: f, size: st.size, createdAt: st.mtime, kind };
    })
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export function backupPath(fileName: string): string {
  if (!NAME_RE.test(fileName)) throw new AppError('Invalid backup name', 400);
  const abs = safeJoin(paths.backups, fileName);
  if (!fs.existsSync(abs)) throw new AppError('Backup not found', 404);
  return abs;
}

export async function lastBackupTime(kind?: string): Promise<Date | null> {
  const list = listBackupFiles().filter((b) => !kind || b.kind === kind);
  return list[0]?.createdAt ?? null;
}

/** Full integrity validation: manifest, per-file SHA-256, SQLite integrity_check, schema presence. */
export async function validateBackup(abs: string): Promise<{ ok: true; manifest: Manifest } > {
  let zip: AdmZip;
  try { zip = new AdmZip(abs); } catch { throw new AppError('This file is not a valid backup archive.', 422); }
  const mEntry = zip.getEntry('manifest.json');
  if (!mEntry) throw new AppError('Backup is missing its manifest.', 422);
  let manifest: Manifest;
  try { manifest = JSON.parse(mEntry.getData().toString('utf8')); } catch { throw new AppError('Backup manifest is unreadable.', 422); }
  if (manifest.app !== 'infinity-gym-os' || manifest.format !== FORMAT_VERSION) throw new AppError('This backup was not created by Infinity Gym OS.', 422);
  for (const [name, meta] of Object.entries(manifest.files)) {
    if (name.includes('..') || name.startsWith('/') || name.includes('\\')) throw new AppError('Backup contains an unsafe file path.', 422);
    const e = zip.getEntry(name);
    if (!e) throw new AppError(`Backup is incomplete (missing ${name}).`, 422);
    if (sha256(e.getData()) !== meta.sha256) throw new AppError(`Backup is corrupted (${name} failed its checksum).`, 422);
  }
  for (const e of zip.getEntries()) {
    if (!e.isDirectory && e.entryName !== 'manifest.json' && !manifest.files[e.entryName]) throw new AppError('Backup contains unexpected files.', 422);
  }
  const dbEntry = zip.getEntry('database/gym.sqlite');
  if (!dbEntry) throw new AppError('Backup has no database.', 422);
  const tmpDb = path.join(paths.tmp, `verify-${Date.now()}.sqlite`);
  fs.mkdirSync(paths.tmp, { recursive: true });
  fs.writeFileSync(tmpDb, dbEntry.getData());
  const client = new PrismaClient({ datasourceUrl: 'file:' + tmpDb.split(path.sep).join('/') });
  try {
    const res = await client.$queryRawUnsafe<{ integrity_check: string }[]>('PRAGMA integrity_check');
    if (res[0]?.integrity_check !== 'ok') throw new AppError('The database inside this backup failed SQLite integrity checks.', 422);
    const t = await client.$queryRawUnsafe<{ name: string }[]>("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('Customer','Membership','_prisma_migrations')");
    if (t.length < 3) throw new AppError('The database inside this backup is not a Gym OS database.', 422);
  } finally {
    await client.$disconnect();
    fs.rmSync(tmpDb, { force: true });
  }
  return { ok: true, manifest };
}

function replaceDir(target: string, zip: AdmZip, prefix: string) {
  const staging = target + '.restore-' + Date.now();
  fs.mkdirSync(staging, { recursive: true });
  for (const e of zip.getEntries()) {
    if (e.isDirectory || !e.entryName.startsWith(prefix + '/')) continue;
    const rel = e.entryName.slice(prefix.length + 1);
    const out = safeJoin(staging, ...rel.split('/'));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, e.getData());
  }
  const old = target + '.old-' + Date.now();
  if (fs.existsSync(target)) fs.renameSync(target, old);
  fs.renameSync(staging, target);
  fs.rmSync(old, { recursive: true, force: true });
}

/**
 * Restore: validate → safety backup of current data → swap database, uploads,
 * documents and config → apply any newer migrations. The previous state remains
 * available as the safety backup.
 */
export async function restoreBackup(fileName: string, adminId: string): Promise<{ safetyBackup: string }> {
  assertLocal();
  return exclusive(async () => {
    const abs = backupPath(fileName);
    await validateBackup(abs);
    const safety = await createBackupUnlocked('SAFETY', adminId);
    const zip = new AdmZip(abs);
    await withWriteLock(async () => {
    await resetDbConnection();
    try {
      for (const suffix of ['-wal', '-shm', '-journal']) fs.rmSync(paths.dbFile + suffix, { force: true });
      const tmp = paths.dbFile + '.restoring';
      fs.writeFileSync(tmp, zip.getEntry('database/gym.sqlite')!.getData());
      fs.renameSync(tmp, paths.dbFile);
      replaceDir(paths.uploads, zip, 'uploads');
      replaceDir(paths.documents, zip, 'documents');
      for (const d of ['enquiries', 'memberships']) fs.mkdirSync(path.join(paths.documents, d), { recursive: true });
      for (const d of ['branding', 'payment-qr']) fs.mkdirSync(path.join(paths.uploads, d), { recursive: true });
      // Session secret is kept from the CURRENT installation (do not overwrite config/).
      runMigrations();
    } catch (e) {
      logError(e);
      throw new AppError(`Restore failed part-way. Your previous data is saved in ${safety.fileName}; restore that backup to roll back.`, 500);
    } finally {
      await ensureDbReady().catch(() => undefined);
    }
    });
    await audit({ adminId, action: 'BACKUP_RESTORED', entityType: 'Backup', entityId: fileName, summary: `Safety backup: ${safety.fileName}` });
    return { safetyBackup: safety.fileName };
  });
}

function runMigrations() {
  const cli = path.join(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js');
  if (!fs.existsSync(cli)) return;
  execFileSync(process.execPath, [cli, 'migrate', 'deploy'], { stdio: 'pipe', env: process.env, cwd: process.cwd(), timeout: 120_000 });
}

/** Accept an uploaded backup ZIP (e.g. from external storage) into the backups folder after validation. */
export async function importUploadedBackup(buf: Buffer, adminId: string): Promise<string> {
  assertLocal();
  if (buf.length > 2 * 1024 * 1024 * 1024) throw new AppError('Backup file is too large.', 413);
  if (buf.subarray(0, 2).toString('latin1') !== 'PK') throw new AppError('This file is not a ZIP backup.', 422);
  const name = `gym-os-backup-${stamp()}-uploaded.zip`;
  const abs = path.join(paths.backups, name);
  fs.writeFileSync(abs, buf);
  try {
    await validateBackup(abs);
  } catch (e) {
    fs.rmSync(abs, { force: true });
    throw e;
  }
  await audit({ adminId, action: 'BACKUP_UPLOADED', entityType: 'Backup', entityId: name });
  return name;
}

export function deleteBackup(fileName: string) {
  fs.rmSync(backupPath(fileName), { force: true });
}
