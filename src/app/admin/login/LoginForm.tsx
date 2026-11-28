'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api-client';

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="card flex flex-col gap-[18px] p-8" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setError(null);
      try {
        await api('/api/admin/login', { body: { username, password } });
        router.replace('/admin');
        router.refresh();
      } catch (err) { setError((err as ApiError).message); setPassword(''); }
      finally { setBusy(false); }
    }}>
      <h1 className="text-2xl font-bold">Sign in</h1>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="u" className="label">Username</label>
        <input id="u" className="field h-12" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="p" className="label">Password</label>
        <input id="p" type="password" className="field h-12" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      <button type="submit" disabled={busy} className="btn-primary h-[50px] text-base">{busy ? 'Signing in…' : 'Sign in'}</button>
      {error && <div role="alert" className="rounded-[10px] bg-[#2A1714] px-3.5 py-3 text-sm leading-snug text-[#F59A8F]">{error}</div>}
    </form>
  );
}
