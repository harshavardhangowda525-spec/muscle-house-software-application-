import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AppError } from '../errors';
import { paths, safeJoin } from '../env';
import { prisma } from '../db';

export type UploadArea = 'branding' | 'payment-qr';
const MAX_BYTES = 5 * 1024 * 1024;
const FILE_RE = /^[a-f0-9]{32}\.(png|jpg)$/;

/** Detect the real image type from magic bytes — never trust the browser's MIME type or file name. */
function sniff(buf: Buffer): 'png' | 'jpg' | null {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  return null;
}

export async function saveImageUpload(file: File, area: UploadArea): Promise<string> {
  if (!file || typeof file.arrayBuffer !== 'function') throw new AppError('No file received.');
  if (file.size > MAX_BYTES) throw new AppError('Image is too large (maximum 5 MB).', 413);
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniff(buf);
  if (!ext) throw new AppError('Upload a PNG or JPEG image.', 415);
  const name = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
  const dir = path.join(paths.uploads, area);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(safeJoin(dir, name), buf, { mode: 0o640 });
  // Also kept in the database so it survives on hosts without persistent disk (cloud preview).
  await prisma.applicationSetting.upsert({ where: { key: `upload:${area}:${name}` }, create: { key: `upload:${area}:${name}`, value: buf.toString('base64') }, update: { value: buf.toString('base64') } });
  return name;
}

export function uploadPath(area: UploadArea, name: string): string {
  if (!FILE_RE.test(name)) throw new AppError('Not found', 404);
  const abs = safeJoin(paths.uploads, area, name);
  if (!fs.existsSync(abs)) throw new AppError('Not found', 404);
  return abs;
}

/** Make sure an uploaded file exists on local disk, restoring it from the database copy if needed. */
export async function ensureUploadOnDisk(area: UploadArea, name: string | null): Promise<void> {
  if (!name || !FILE_RE.test(name)) return;
  const abs = safeJoin(paths.uploads, area, name);
  if (fs.existsSync(abs)) return;
  const row = await prisma.applicationSetting.findUnique({ where: { key: `upload:${area}:${name}` } });
  if (!row) return;
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, Buffer.from(row.value, 'base64'));
}

export function removeUpload(area: UploadArea, name: string | null): void {
  if (!name || !FILE_RE.test(name)) return;
  try { fs.rmSync(safeJoin(paths.uploads, area, name), { force: true }); } catch { /* ignore */ }
  prisma.applicationSetting.deleteMany({ where: { key: `upload:${area}:${name}` } }).catch(() => undefined);
}
