'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api-client';

export function Sidebar({ gymName, logoUrl, role, displayName, awaiting, duplicates }: { gymName: string; logoUrl: string | null; role: string; displayName: string; awaiting: number; duplicates: number }) {
  const path = usePathname();
  const router = useRouter();
  const items: { label: string; href: string; badge?: number; owner?: boolean }[] = [
    { label: 'Overview', href: '/admin' },
    { label: 'Enquiries', href: '/admin/enquiries' },
    { label: 'Members', href: '/admin/members', badge: duplicates || undefined },
    { label: 'Pending payments', href: '/admin/payments', badge: awaiting || undefined },
    { label: 'Membership plans', href: '/admin/plans', owner: true },
    { label: 'Documents', href: '/admin/documents' },
    { label: 'Terms & conditions', href: '/admin/terms', owner: true },
    { label: 'Backup & restore', href: '/admin/backup', owner: true },
    { label: 'Settings', href: '/admin/settings' },
    { label: 'Audit log', href: '/admin/audit', owner: true },
  ];
  const initials = gymName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return (
    <nav aria-label="Admin" className="flex w-full flex-col gap-1 border-b border-ink-750 bg-ink-900 px-4 py-5 lg:min-h-screen lg:w-[248px] lg:flex-none lg:border-b-0 lg:border-r">
      <div className="flex items-center gap-3 px-2 pb-4">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="h-9 w-9 rounded-[10px] object-contain" />
        ) : <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-accent font-display text-lg font-extrabold text-ink-950">{initials}</div>}
        <div className="flex min-w-0 flex-col"><span className="truncate text-[15px] font-bold">{gymName}</span><span className="text-xs text-fog-500">Gym OS</span></div>
      </div>
      <div className="flex flex-wrap gap-1 lg:flex-col">
        {items.filter((i) => !i.owner || role === 'OWNER').map((i) => {
          const active = i.href === '/admin' ? path === '/admin' : path.startsWith(i.href);
          return (
            <Link key={i.href} href={i.href} aria-current={active ? 'page' : undefined}
              className={`flex h-[42px] items-center gap-2.5 rounded-[10px] px-3 text-sm font-medium ${active ? 'bg-ink-750 text-fog-100 shadow-[inset_3px_0_0_rgb(var(--accent))]' : 'text-fog-400 hover:bg-ink-800 hover:text-fog-100'}`}>
              {i.label}
              {i.badge ? <span className="ml-auto inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-ink-950">{i.badge}</span> : null}
            </Link>
          );
        })}
        <button type="button" onClick={async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => undefined); router.push('/admin/login'); router.refresh(); }}
          className="flex h-[42px] items-center rounded-[10px] px-3 text-left text-sm font-medium text-fog-400 hover:bg-ink-800 hover:text-fog-100">Log out</button>
      </div>
      <div className="mt-auto hidden px-2 pt-6 text-xs text-fog-600 lg:block">Signed in as {displayName} ({role === 'OWNER' ? 'Owner' : 'Staff'})<br />Powered by Infinity Web &amp; Apps</div>
    </nav>
  );
}
