// Ensures the persistent data directory exists and keeps DATABASE_URL in .env
// pointing at <GYM_OS_DATA_DIR>/database/gym.sqlite (absolute path).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Cloud preview (Vercel + Neon) is configured through environment variables only.
if (process.env.VERCEL || /^postgres/.test(process.env.DATABASE_URL || '')) process.exit(0);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(root, '.env');
const examplePath = path.join(root, '.env.example');

function fail(msg) {
  console.error('\n[Gym OS] ERROR: ' + msg + '\n');
  process.exit(1);
}

if (!fs.existsSync(envPath)) {
  if (!fs.existsSync(examplePath)) fail('.env.example is missing — reinstall the application files.');
  fs.copyFileSync(examplePath, envPath);
  console.log('[Gym OS] Created .env from .env.example');
}

const raw = fs.readFileSync(envPath, 'utf8');
const lines = raw.split(/\r?\n/);
const env = {};
for (const line of lines) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
}

const dataDir = path.resolve(root, process.env.GYM_OS_DATA_DIR || env.GYM_OS_DATA_DIR || './gym-os-data');
const dirs = [
  'database', 'documents/enquiries', 'documents/memberships', 'uploads/branding', 'uploads/payment-qr',
  'backups', 'logs', 'config', 'tmp',
];
try {
  for (const d of dirs) fs.mkdirSync(path.join(dataDir, d), { recursive: true });
} catch (e) {
  fail('Cannot create data directory at ' + dataDir + ': ' + e.message);
}

const secretFile = path.join(dataDir, 'config', 'session.secret');
if (!fs.existsSync(secretFile)) {
  fs.writeFileSync(secretFile, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  console.log('[Gym OS] Generated a new session secret');
}

const dbFile = path.join(dataDir, 'database', 'gym.sqlite').split(path.sep).join('/');
// socket_timeout = SQLite busy timeout (seconds) on every pooled connection.
const dbUrl = 'file:' + dbFile + '?connection_limit=1&pool_timeout=30&socket_timeout=15';
let found = false;
const out = lines.map((line) => {
  if (/^\s*DATABASE_URL\s*=/.test(line)) { found = true; return 'DATABASE_URL="' + dbUrl + '"'; }
  return line;
});
if (!found) out.push('DATABASE_URL="' + dbUrl + '"');
const next = out.join('\n');
if (next !== raw) fs.writeFileSync(envPath, next);
