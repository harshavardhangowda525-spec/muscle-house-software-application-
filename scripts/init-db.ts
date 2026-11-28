import { loadDotEnv, migrateDeploy, fail } from './_common';

loadDotEnv();
(async () => {
  try {
    migrateDeploy();
    const { prisma } = await import('../src/server/db');
    const { getSettings, saveSettings } = await import('../src/server/settings');
    await saveSettings(await getSettings());
    const admins = await prisma.adminUser.count();
    console.log(`\n[Gym OS] Database ready. Administrator accounts: ${admins}.`);
    if (!admins) console.log('[Gym OS] Next step: create the owner account with create-admin.bat (or npm run admin:create).');
    await prisma.$disconnect();
  } catch (e) {
    fail('Database initialisation failed: ' + (e as Error).message);
  }
})();
