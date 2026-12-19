import Link from 'next/link';
import { pageAdmin } from '@/server/page-auth';
import { getDashboard } from '@/server/services/dashboard';
import { formatINR } from '@/lib/money';
import { formatDateTime, todayISO, formatDate } from '@/lib/dates';
import { Card, Empty, PageHeader } from '@/components/admin/ui';
import { DailyBars, HBar, RevenueBars } from '@/components/admin/charts';

export default async function Overview(props: { searchParams: Promise<{ range?: string; denied?: string }> }) {
  const searchParams = await props.searchParams;
  await pageAdmin();
  const days = searchParams.range === '7' ? 7 : searchParams.range === '90' ? 90 : 30;
  const d = await getDashboard(days);
  const k = d.kpis;
  const tiles: [string, string, string, string?][] = [
    ['Total enquiries', String(k.totalEnquiries), 'All time', '/admin/enquiries'],
    ["Today's enquiries", String(k.todaysEnquiries), formatDate(todayISO()), '/admin/enquiries'],
    ['Registered members', String(k.totalMembers), 'Customers with a registration', '/admin/members'],
    ['Active memberships', String(k.activeMemberships), `${k.expiringSoon} expire within 7 days`, '/admin/members?status=ACTIVE'],
    ['Pending payment', String(k.pendingPayment), 'Not yet paid', '/admin/payments?tab=PENDING'],
    ['Awaiting verification', String(k.awaitingVerification), 'Customer says paid', '/admin/payments'],
    ['Converted enquiries', String(k.convertedEnquiries), `${k.conversionRate}% conversion rate`, '/admin/enquiries?status=CONVERTED'],
    ['Verified revenue', formatINR(k.verifiedRevenuePaise), `Last ${days} days`],
  ];
  const empty = k.totalEnquiries === 0 && k.totalMembers === 0;
  return (
    <>
      <PageHeader title="Overview" sub={formatDate(todayISO())} actions={
        <div className="flex rounded-[10px] border border-ink-700 p-1 text-sm">
          {[7, 30, 90].map((n) => <Link key={n} href={`/admin?range=${n}`} className={`rounded-lg px-3 py-1.5 ${n === days ? 'bg-ink-750 font-semibold' : 'text-fog-500'}`}>{n} days</Link>)}
        </div>
      } />
      {searchParams.denied && <div className="rounded-xl bg-[#2A1714] px-4 py-3 text-sm text-[#F59A8F]">That area is available to the owner account only.</div>}
      {k.duplicates > 0 && <Link href="/admin/members?duplicates=1" className="rounded-xl bg-[#2A2410] px-4 py-3 text-sm text-[#F2D36B]">{k.duplicates} customer record(s) share a mobile number with another customer — review possible duplicates →</Link>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {tiles.map(([label, value, sub, href]) => {
          const inner = (<><span className="text-[13px] font-medium text-fog-500">{label}</span><span className="text-[30px] font-bold tracking-tight">{value}</span><span className="text-xs text-fog-600">{sub}</span></>);
          return href
            ? <Link key={label} href={href} className="card flex flex-col gap-2 px-5 py-[18px] hover:border-ink-600">{inner}</Link>
            : <div key={label} className="card flex flex-col gap-2 px-5 py-[18px]">{inner}</div>;
        })}
      </div>
      {empty ? (
        <Card><Empty title="No records yet" sub="Statistics appear here as soon as customers submit enquiries or registrations at the kiosk." /></Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
            <Card title={`Enquiries vs registrations · last ${days} days`}><DailyBars series={d.series} /></Card>
            <Card title="Popular plans">
              {d.popular.length ? <HBar rows={d.popular} /> : <Empty title="No registrations yet" />}
              <div className="mt-1 flex justify-between border-t border-ink-700 pt-3.5 text-sm"><span className="text-fog-500">Enquiry → member conversion</span><span className="font-bold text-accent">{k.conversionRate}%</span></div>
            </Card>
          </div>
          <Card title={`Verified revenue · last ${days} days · ${formatINR(k.verifiedRevenuePaise)}`}><RevenueBars series={d.series} /></Card>
        </>
      )}
      <Card title="Recent activity">
        {d.recent.length === 0 ? <Empty title="No activity yet" /> : (
          <ul className="flex flex-col">
            {d.recent.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3.5 border-t border-ink-750 py-3 first:border-0">
                <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: a.action.startsWith('PAYMENT_VERIFIED') ? '#7FA82A' : a.action.startsWith('PAYMENT') ? '#F2D36B' : a.action.startsWith('ENQUIRY') ? '#5A7BD6' : '#8A9098' }} />
                <span className="min-w-[240px] flex-1 text-sm">{a.action.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())} · {a.changeSummary}</span>
                <span className="text-[13px] text-fog-600">{formatDateTime(a.timestamp)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
