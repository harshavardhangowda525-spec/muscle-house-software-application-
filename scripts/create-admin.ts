import { loadDotEnv, ask, arg, fail } from './_common';

loadDotEnv();
(async () => {
  const { prisma } = await import('../src/server/db');
  const { createAdminUser } = await import('../src/server/services/users');
  const existing = await prisma.adminUser.count();
  console.log('\n=== Infinity Gym OS — create administrator account ===\n');
  const role = (arg('role') ?? (existing === 0 ? 'OWNER' : (await ask('Role (OWNER/STAFF) [STAFF]: ')) || 'STAFF')).toUpperCase();
  if (role !== 'OWNER' && role !== 'STAFF') fail('Role must be OWNER or STAFF');
  const username = arg('username') ?? (await ask('Username (e.g. owner): '));
  const displayName = arg('name') ?? ((await ask(`Display name [${username}]: `)) || username);
  let password = process.env.GYM_OS_ADMIN_PASSWORD ?? '';
  if (!password) {
    password = await ask('Password (min 10 chars, letters + numbers): ', true);
    const again = await ask('Repeat password: ', true);
    if (password !== again) fail('Passwords do not match.');
  }
  try {
    const u = await createAdminUser({ username, displayName, password, role: role as 'OWNER' | 'STAFF' });
    console.log(`\n[Gym OS] Created ${u.role.toLowerCase()} account "${u.username}". Sign in at /admin.\n`);
  } catch (e) {
    fail((e as Error).message);
  } finally {
    await prisma.$disconnect();
  }
})();
