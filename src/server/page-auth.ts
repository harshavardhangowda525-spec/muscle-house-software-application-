import { redirect } from 'next/navigation';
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
