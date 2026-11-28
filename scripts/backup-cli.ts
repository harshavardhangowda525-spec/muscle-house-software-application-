import { loadDotEnv, fail } from './_common';

loadDotEnv();
(async () => {
  const { createBackup } = await import('../src/server/services/backup');
  const { prisma } = await import('../src/server/db');
  try {
    const r = await createBackup('CLI');
    console.log(`\n[Gym OS] Backup created: ${r.fileName} (${(r.size / 1024 / 1024).toFixed(1)} MB)`);
    console.log(r.externalCopy ? `[Gym OS] External copy: ${r.externalCopy}` : '[Gym OS] No external copy location configured (Settings → Backups). Copy the file somewhere safe.');
  } catch (e) {
    fail('Backup failed: ' + (e as Error).message);
  } finally {
    await prisma.$disconnect();
  }
})();
