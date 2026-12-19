import { notFound, redirect } from 'next/navigation';
import { AppError } from './errors';
import { currentAdmin, type AdminContext } from './auth';
import { ensureDbReady } from './db';

/** For admin server pages: redirect to sign-in when there is no valid session. */
export async function pageAdmin(role?: 'OWNER'): Promise<AdminContext> {
  await ensureDbReady();
  const admin = await currentAdmin();
  if (!admin) redirect('/admin/login');
  if (role === 'OWNER' && admin.role !== 'OWNER') redirect('/admin?denied=1');
  return admin;
}

/** For detail pages: a record that does not exist (old link, typo) shows the not-found page instead of crashing. */
export async function orNotFound<T>(p: Promise<T>): Promise<NonNullable<T>> {
  try {
    const v = await p;
    if (v == null) notFound();
    return v as NonNullable<T>;
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
}
