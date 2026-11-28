import { pageAdmin } from '@/server/page-auth';
import { getSettings } from '@/server/settings';
import { listAdminUsers } from '@/server/services/users';
import { PageHeader } from '@/components/admin/ui';
import { SettingsForm, PasswordForm, UsersPanel, RetentionPanel } from './forms';

export default async function SettingsPage() {
  const admin = await pageAdmin();
  if (admin.role !== 'OWNER') {
    return (<><PageHeader title="Settings" sub="Only the owner account can change gym settings." /><PasswordForm /></>);
  }
  const [s, users] = await Promise.all([getSettings(), listAdminUsers()]);
  return (
    <>
      <PageHeader title="Settings" sub="Branding, payments, the kiosk form and backups. Changes apply to the kiosk the next time it returns to the welcome screen." />
      <SettingsForm initial={s} />
      <UsersPanel users={users.map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null, createdAt: u.createdAt.toISOString() }))} selfId={admin.id} />
      <RetentionPanel days={s.retention.closedEnquiryRetentionDays} />
      <PasswordForm />
    </>
  );
}
