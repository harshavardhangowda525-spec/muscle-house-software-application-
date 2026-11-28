import { ensureDbReady, prisma } from './db';
import { getSettings } from './settings';
import { createBackup, listBackupFiles } from './services/backup';
import { expireMemberships } from './services/memberships';
import { logError, logInfo } from './log';
import { todayISO, toISO } from '@/lib/dates';

const g = globalThis as unknown as { __gymScheduler?: NodeJS.Timeout };

async function tick() {
  try {
    await ensureDbReady();
    await expireMemberships();
    await prisma.adminSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    const s = await getSettings();
    if (s.backup.autoDailyEnabled && new Date().getHours() >= s.backup.autoHour) {
      const today = todayISO();
      const doneToday = listBackupFiles().some((b) => b.kind === 'auto' && toISO(b.createdAt.getFullYear(), b.createdAt.getMonth() + 1, b.createdAt.getDate()) === today);
      if (!doneToday) {
        await createBackup('AUTO');
        logInfo('Automatic daily backup completed');
      }
    }
  } catch (e) {
    logError(e);
  }
}

/** Runs while the server is running: daily backup, membership expiry, session cleanup. */
export function startScheduler() {
  if (g.__gymScheduler) return;
  setTimeout(tick, 15_000);
  g.__gymScheduler = setInterval(tick, 10 * 60 * 1000);
  logInfo('Background scheduler started');
}
