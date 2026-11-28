import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Every test run gets its own throw-away data directory and SQLite database.
const g = globalThis as unknown as { __gymTestDir?: string };
if (!g.__gymTestDir) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gymos-test-'));
  g.__gymTestDir = dir;
  process.env.GYM_OS_DATA_DIR = dir;
  fs.mkdirSync(path.join(dir, 'database'), { recursive: true });
  process.env.DATABASE_URL = 'file:' + path.join(dir, 'database', 'gym.sqlite').split(path.sep).join('/') + '?connection_limit=1&pool_timeout=30&socket_timeout=15';
  process.env.GYM_OS_DISABLE_SCHEDULER = 'true';
  execFileSync(process.execPath, [path.join(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy'], { stdio: 'pipe', env: process.env });
}
