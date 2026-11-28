import { redirect } from 'next/navigation';
import { currentAdmin } from '@/server/auth';
import { ensureDbReady, prisma } from '@/server/db';
import { getSettings } from '@/server/settings';
import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  await ensureDbReady();
  if (await currentAdmin()) redirect('/admin');
  const [s, users] = await Promise.all([getSettings(), prisma.adminUser.count()]);
  const initials = s.gymName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-[440px] flex-col gap-7">
        <div className="flex items-center gap-3.5">
          {s.logoFile ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/files/branding/${s.logoFile}`} alt="" className="h-12 w-12 rounded-xl object-contain" />
          ) : <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent font-display text-2xl font-extrabold text-ink-950">{initials}</div>}
          <div className="flex flex-col">
            <span className="font-display text-[22px] font-bold uppercase tracking-wide">{s.gymName}</span>
            <span className="text-[13px] text-fog-500">Gym OS · Staff console</span>
          </div>
        </div>
        {users === 0 ? (
          <div className="card flex flex-col gap-3 p-8">
            <h1 className="text-2xl font-bold">No administrator account yet</h1>
            <p className="text-sm leading-relaxed text-fog-400">For security there is no default password. On the gym computer, open the application folder and run <code className="rounded bg-ink-950 px-1.5 py-0.5">create-admin.bat</code> (or <code className="rounded bg-ink-950 px-1.5 py-0.5">npm run admin:create</code>) to create the owner account, then refresh this page.</p>
          </div>
        ) : <LoginForm />}
        <p className="text-center text-[13px] leading-relaxed text-fog-600">Local network only · Sessions expire after 30 minutes idle<br />Powered by Infinity Web &amp; Apps</p>
      </div>
    </div>
  );
}
