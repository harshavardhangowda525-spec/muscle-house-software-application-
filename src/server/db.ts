import { PrismaClient, type Prisma } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaPragmas?: Promise<void> };

function create(): PrismaClient {
  return new PrismaClient({ log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'] });
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? create();
if (!globalForPrisma.prisma) globalForPrisma.prisma = prisma;

/**
 * Apply SQLite pragmas once per process: WAL for concurrent tablet + admin access,
 * busy timeout so simultaneous writes wait instead of failing.
 */
export async function ensureDbReady(): Promise<void> {
  if (!globalForPrisma.prismaPragmas) {
    globalForPrisma.prismaPragmas = (async () => {
      if (!(process.env.DATABASE_URL ?? '').startsWith('file:')) return; // Postgres (cloud preview)
      await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
      await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
      await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
    })().catch((e) => {
      globalForPrisma.prismaPragmas = undefined;
      throw e;
    });
  }
  return globalForPrisma.prismaPragmas;
}

/** Force the next query to reopen the database (used after a restore). */
export async function resetDbConnection(): Promise<void> {
  await prisma.$disconnect();
  globalForPrisma.prismaPragmas = undefined;
}

export type Tx = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

/**
 * SQLite allows one writer at a time. Concurrent interactive transactions from the
 * tablet and the admin PC would otherwise fail with lock timeouts, so all write
 * transactions in this (single) server process are queued through one async lock.
 * Readers are never blocked (WAL mode).
 */
const lockState = globalThis as unknown as { __gymWriteChain?: Promise<unknown> };
export async function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = lockState.__gymWriteChain ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((r) => { release = r; });
  lockState.__gymWriteChain = prev.then(() => next);
  await prev.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
  }
}

/** Interactive write transaction: serialised, with generous timeouts. */
export function writeTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withWriteLock(() => prisma.$transaction((tx) => fn(tx), { maxWait: 20_000, timeout: 30_000 }));
}

/** Batch (array) write transaction, serialised. */
export function writeBatch(ops: Prisma.PrismaPromise<unknown>[]): Promise<unknown[]> {
  return withWriteLock(() => prisma.$transaction(ops));
}
