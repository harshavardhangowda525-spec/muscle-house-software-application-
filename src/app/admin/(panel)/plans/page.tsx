import { pageAdmin } from '@/server/page-auth';
import { listAllPlans } from '@/server/services/plans';
import { PageHeader } from '@/components/admin/ui';
import { PlansEditor } from './editor';

export default async function PlansPage() {
  await pageAdmin('OWNER');
  const plans = await listAllPlans();
  return (
    <>
      <PageHeader title="Membership plans" sub="Use the arrows to reorder. Price changes never alter existing registrations — each registration keeps a snapshot of its price." />
      <PlansEditor plans={plans} />
    </>
  );
}
