import { pageAdmin } from '@/server/page-auth';
import { listTerms } from '@/server/services/terms';
import { PageHeader } from '@/components/admin/ui';
import { TermsManager } from './manager';

export default async function TermsPage() {
  await pageAdmin('OWNER');
  const rows = await listTerms();
  const active = rows.find((r) => r.isActive);
  return (
    <>
      <PageHeader title="Terms & conditions" sub="Paste the gym’s official terms, check the preview, then publish. Published versions cannot be edited — create a new version instead." />
      {!active && <div className="rounded-xl bg-[#2A2410] px-4 py-3 text-sm text-[#F2D36B]">Official gym terms and conditions pending configuration. The kiosk will not accept registrations until a version is published.</div>}
      {active?.isDemo && <div className="rounded-xl bg-[#2A2410] px-4 py-3 text-sm text-[#F2D36B]">The active version is demonstration text. Registrations are blocked outside demo mode until official terms are published.</div>}
      <TermsManager rows={rows.map((r) => ({ id: r.id, version: r.version, title: r.title, content: r.content, effectiveDate: r.effectiveDate, status: r.status, isActive: r.isActive, isMaterialChange: r.isMaterialChange, isDemo: r.isDemo, publishedAt: r.publishedAt?.toISOString() ?? null, acceptances: r._count.acceptances }))} />
    </>
  );
}
