import Link from 'next/link';
import { PageHeader } from '@/components/admin/ui';

/** Shown when a link points at a record that no longer exists (old bookmark, merged customer, typo). */
export default function AdminNotFound() {
  return (
    <>
      <PageHeader title="Not found" sub="That record does not exist. It may have been merged, removed by the retention clean-up, or the link is incomplete." />
      <div className="flex flex-wrap gap-3">
        <Link href="/admin/enquiries" className="btn-secondary h-11 px-5 text-sm">Enquiries</Link>
        <Link href="/admin/members" className="btn-secondary h-11 px-5 text-sm">Members</Link>
        <Link href="/admin" className="btn-primary h-11 px-5 text-sm">Overview</Link>
      </div>
    </>
  );
}
