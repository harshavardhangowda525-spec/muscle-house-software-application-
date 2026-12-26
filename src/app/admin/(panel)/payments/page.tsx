import Link from 'next/link';
import { pageAdmin } from '@/server/page-auth';
import { listPaymentQueue } from '@/server/services/memberships';
import { prisma } from '@/server/db';
import { formatINR } from '@/lib/money';
import { formatDate, formatDateTime, durationLabel } from '@/lib/dates';
import { parseSnapshot, planTitle } from '@/lib/plan';
import { Empty, PageHeader } from '@/components/admin/ui';
import { VerifyPanel } from './verify';

const TABS = [['AWAITING_VERIFICATION', 'Awaiting verification'], ['PENDING', 'Pending payment'], ['REJECTED', 'Rejected'], ['VERIFIED', 'Recently verified']] as const;

export default async function PaymentsPage(props: { searchParams: Promise<{ tab?: string; id?: string }> }) {
  const searchParams = await props.searchParams;
  await pageAdmin();
  const tab = (TABS.find(([k]) => k === searchParams.tab)?.[0] ?? 'AWAITING_VERIFICATION') as (typeof TABS)[number][0];
  const [rows, counts] = await Promise.all([
    listPaymentQueue(tab),
    prisma.payment.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const selected = rows.find((r) => r.id === searchParams.id) ?? rows[0];
  const actionable = tab === 'AWAITING_VERIFICATION' || tab === 'PENDING';
  return (
    <>
      <PageHeader title="Pending payments" sub="Check your UPI merchant app or bank statement before verifying. Customers who chose cash or card at the kiosk are shown as “at desk”: collect the payment, then verify. A customer tapping “I have paid” is never treated as proof." />
      <div className="flex flex-wrap gap-2">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/admin/payments?tab=${k}`} className={`inline-flex h-9 items-center rounded-full px-3.5 text-sm ${k === tab ? 'bg-fog-100 font-semibold text-ink-950' : 'border border-ink-700 text-fog-300'}`}>
            {label}{k !== 'VERIFIED' ? ` · ${count(k)}` : ''}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? <Empty title="Nothing here" sub={tab === 'AWAITING_VERIFICATION' ? 'No customers are waiting for payment verification.' : undefined} /> : (
        <div className="flex flex-wrap items-start gap-5">
          <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-2.5">
            {rows.map((p) => {
              const snap = parseSnapshot(p.membership.planSnapshot);
              const sel = selected?.id === p.id;
              return (
                <Link key={p.id} href={`/admin/payments?tab=${tab}&id=${p.id}`} className={`flex flex-col gap-1.5 rounded-[14px] bg-ink-850 p-4 ${sel && actionable ? 'border-2 border-accent' : 'border border-ink-750'}`}>
                  <div className="flex justify-between gap-2"><span className="font-semibold">{p.membership.customer.fullName}</span><span className="font-bold">{formatINR(p.amountPaise)}</span></div>
                  <div className="flex justify-between gap-2 text-[13px] text-fog-500">
                    <span>{p.membership.membershipReference} · {planTitle(snap)}</span>
                    <span>{tab === 'VERIFIED' ? `Verified ${formatDateTime(p.verifiedAt)}${p.verifiedBy ? ' by ' + p.verifiedBy.displayName : ''}` : tab === 'REJECTED' ? `Rejected ${formatDateTime(p.rejectedAt)}` : p.submittedAt ? (p.paymentMethod === 'CASH' || p.paymentMethod === 'CARD' ? `${p.paymentMethod === 'CASH' ? 'Cash' : 'Card'} at desk · ${formatDateTime(p.submittedAt)}` : `Declared ${formatDateTime(p.submittedAt)}`) : `Registered ${formatDateTime(p.createdAt)}`}</span>
                  </div>
                  {tab === 'REJECTED' && p.rejectedReason && <span className="text-[13px] text-[#F59A8F]">{p.rejectedReason}</span>}
                </Link>
              );
            })}
          </div>
          <div className="min-w-0 flex-[2_1_480px]">
            {selected && actionable ? (() => {
              const snap = parseSnapshot(selected.membership.planSnapshot);
              return (
                <VerifyPanel key={selected.id} membershipId={selected.membershipId} payment={{ id: selected.id, status: selected.status, amount: formatINR(selected.amountPaise), txn: selected.transactionReference, submittedAt: selected.submittedAt ? formatDateTime(selected.submittedAt) : null, method: selected.paymentMethod }}
                  name={selected.membership.customer.fullName} reference={selected.membership.membershipReference} plan={snap ? `${planTitle(snap)} · ${durationLabel(snap.duration, snap.durationUnit)}` : '—'}
                  start={formatDate(selected.membership.startDate)} expiry={formatDate(selected.membership.expiryDate)} enquiryRef={null} />
              );
            })() : selected ? (
              <div className="card p-6"><Link className="btn-secondary h-10 px-4 text-sm" href={`/admin/members/${selected.membershipId}`}>Open registration {selected.membership.membershipReference}</Link></div>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
