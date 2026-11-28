import Link from 'next/link';
import type { ReactNode } from 'react';
import { tone } from '@/lib/labels';

export function Pill({ status, label }: { status: string; label?: string }) {
  return <span style={tone(status)} className="inline-flex h-[26px] items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold">{label ?? status}</span>;
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-[28px] font-bold">{title}</h1>
        {sub && <div className="text-sm text-fog-500">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, className = '', actions }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={`card flex flex-col gap-4 p-5 md:p-6 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function KV({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex flex-col gap-0.5">
          <dt className="text-xs text-fog-500">{k}</dt>
          <dd className="text-[15px] font-medium">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-12 text-center">
      <div className="text-base font-semibold">{title}</div>
      {sub && <div className="max-w-md text-sm text-fog-500">{sub}</div>}
    </div>
  );
}

export function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (p: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-fog-500">
      <span>Showing {from}–{to} of {total}</span>
      <div className="flex gap-1.5">
        {page > 1 ? <Link className="btn-secondary h-9 px-3" href={hrefFor(page - 1)}>Previous</Link> : <span className="btn-secondary h-9 px-3 opacity-40">Previous</span>}
        <span className="flex h-9 items-center px-3">Page {page} of {pages}</span>
        {page < pages ? <Link className="btn-secondary h-9 px-3" href={hrefFor(page + 1)}>Next</Link> : <span className="btn-secondary h-9 px-3 opacity-40">Next</span>}
      </div>
    </div>
  );
}

export function Th({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return <th className={`px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-fog-500 ${className}`}>{children}</th>;
}
export function Td({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return <td className={`px-4 py-3.5 align-middle ${className}`}>{children}</td>;
}
export function TableBox({ children, minWidth = 900 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-ink-750 bg-ink-850">
      <table className="w-full border-collapse text-sm" style={{ minWidth }}>{children}</table>
    </div>
  );
}
