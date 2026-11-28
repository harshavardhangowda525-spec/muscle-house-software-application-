import Link from 'next/link';

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4 text-center">
        <h1 className="font-display text-4xl font-extrabold uppercase">Infinity Gym OS</h1>
        <p className="text-fog-500">Choose where this device should go.</p>
        <div className="grid gap-3">
          <Link href="/kiosk" className="btn-primary h-14 text-lg">Customer kiosk</Link>
          <Link href="/admin" className="btn-secondary h-14 text-lg">Staff dashboard</Link>
        </div>
        <p className="pt-6 text-xs text-fog-600">Powered by Infinity Web &amp; Apps</p>
      </div>
    </main>
  );
}
