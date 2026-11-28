import { pageAdmin } from '@/server/page-auth';
import { getSettings } from '@/server/settings';
import { prisma } from '@/server/db';
import { hexToRgb } from '@/lib/color';
import { Sidebar } from '@/components/admin/Sidebar';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await pageAdmin();
  const [s, awaiting, duplicates] = await Promise.all([
    getSettings(),
    prisma.payment.count({ where: { status: 'AWAITING_VERIFICATION' } }),
    prisma.customer.count({ where: { possibleDuplicate: true, archivedAt: null } }),
  ]);
  return (
    <div className="flex min-h-screen flex-col lg:flex-row" style={{ ['--accent' as string]: hexToRgb(s.primaryColor) }}>
      <Sidebar gymName={s.gymName} logoUrl={s.logoFile ? `/api/files/branding/${s.logoFile}` : null} role={admin.role} displayName={admin.displayName} awaiting={awaiting} duplicates={duplicates} />
      <main className="flex min-w-0 flex-1 flex-col gap-6 px-4 py-6 md:px-8 md:py-7">
        {s.demoMode && <div className="rounded-xl bg-[#2A2410] px-4 py-2.5 text-sm font-semibold text-[#F2D36B]">DEMO MODE — this installation contains sample data only. Initialise a production database before handover.</div>}
        {children}
      </main>
    </div>
  );
}
