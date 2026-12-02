export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.GYM_OS_DISABLE_SCHEDULER !== 'true' && !process.env.VERCEL) {
    const { startScheduler } = await import('./server/scheduler');
    startScheduler();
  }
}
