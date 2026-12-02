import { pageAdmin } from '@/server/page-auth';
import { listBackupFiles } from '@/server/services/backup';
import { getSettings } from '@/server/settings';
import { paths, isCloudPreview } from '@/server/env';
import { PageHeader } from '@/components/admin/ui';
import { BackupManager } from './manager';

export default async function BackupPage() {
  await pageAdmin('OWNER');
  if (isCloudPreview()) {
    return (<><PageHeader title="Backup & restore" /><div className="card p-6 text-sm leading-relaxed text-fog-300">This is the online <strong>cloud preview</strong>. Backup &amp; restore (consistent database snapshots, external USB/NAS copies, validated restore) runs on the gym’s own reception computer in the real installation, and is disabled here.</div></>);
  }
  const [list, s] = await Promise.all([Promise.resolve(listBackupFiles()), getSettings()]);
  return (
    <>
      <PageHeader title="Backup & restore" sub={`Backups are stored in ${paths.backups}`} />
      <div className="rounded-xl bg-[#2A2410] px-4 py-3 text-sm leading-relaxed text-[#F2D36B]">
        Backups kept only on this computer do <strong>not</strong> protect you if the computer fails, is stolen or its disk dies. Set an external backup location (USB drive or network folder) in Settings, and regularly download a backup to keep somewhere else.
        {s.backup.externalDir ? <> External copy location: <strong>{s.backup.externalDir}</strong>.</> : <> No external location is configured.</>}
      </div>
      <BackupManager backups={list.map((b) => ({ ...b, createdAt: b.createdAt.toISOString() }))} auto={s.backup.autoDailyEnabled} autoHour={s.backup.autoHour} retain={s.backup.retainCount} />
    </>
  );
}
