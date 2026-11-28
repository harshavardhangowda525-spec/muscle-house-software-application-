import fs from 'node:fs';
import path from 'node:path';
import { loadDotEnv, migrateDeploy, fail, ask, flag } from './_common';

/**
 * Prepare a clean production database before client handover.
 * Backs up the current data first, then removes ALL customer records, documents and
 * uploads (demo data included). Plans, terms, settings and admin accounts are removed too,
 * unless --keep-config is passed (keeps settings, plans, non-demo terms and admin accounts).
 * STOP the Gym OS server before running this.
 */
loadDotEnv();
(async () => {
  const { paths } = await import('../src/server/env');
  const { prisma, writeBatch } = await import('../src/server/db');
  const { createBackup } = await import('../src/server/services/backup');
  console.log('\n=== Infinity Gym OS — initialise PRODUCTION database ===');
  console.log('This permanently removes all enquiries, members, payments, documents and demo data.');
  console.log('Make sure the Gym OS server is STOPPED before continuing.\n');
  if (!flag('yes')) {
    const a = await ask('Type ERASE to continue: ');
    if (a !== 'ERASE') fail('Cancelled.');
  }
  const keep = flag('keep-config');
  try {
    if (fs.existsSync(paths.dbFile)) {
      const b = await createBackup('CLI');
      console.log(`[Gym OS] Safety backup saved: ${b.fileName}`);
    }
    if (keep) {
      await writeBatch([
        prisma.document.deleteMany(), prisma.staffNote.deleteMany(), prisma.termsAcceptance.deleteMany(), prisma.payment.deleteMany(),
        prisma.membership.deleteMany(), prisma.enquiry.deleteMany(), prisma.customer.deleteMany(), prisma.referenceCounter.deleteMany(),
        prisma.auditLog.deleteMany(), prisma.adminSession.deleteMany(), prisma.termsVersion.deleteMany({ where: { isDemo: true } }),
      ]);
      const { getSettings, saveSettings } = await import('../src/server/settings');
      const s = await getSettings();
      s.demoMode = false;
      await saveSettings(s);
      await prisma.$disconnect();
    } else {
      await prisma.$disconnect();
      for (const suffix of ['', '-wal', '-shm', '-journal']) fs.rmSync(paths.dbFile + suffix, { force: true });
      fs.rmSync(paths.uploads, { recursive: true, force: true });
    }
    fs.rmSync(paths.documents, { recursive: true, force: true });
    for (const d of ['documents/enquiries', 'documents/memberships', 'uploads/branding', 'uploads/payment-qr']) fs.mkdirSync(path.join(path.dirname(paths.documents), d), { recursive: true });
    migrateDeploy();
    console.log('\n[Gym OS] Production database is ready and empty.');
    if (!keep) console.log('[Gym OS] Next: run create-admin.bat, then configure branding, plans, payment and the official terms in /admin.\n');
  } catch (e) {
    fail((e as Error).message);
  }
})();
