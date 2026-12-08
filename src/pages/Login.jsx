import { useState } from 'react';
import { Alert, Button, Field, Input } from '../components/ui';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { OmicraMark, PoweredByOmicra } from '../brand/Omicra';

function Shell({ children, title, subtitle }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-11 items-center justify-center rounded-lg bg-navy-900 text-white">
            <OmicraMark size={26} ring="#FFFFFF" title="Omicra Garment" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        <div className="rounded-xl border border-line bg-white p-6 shadow-xs">{children}</div>
        <div className="mt-6 flex justify-center"><PoweredByOmicra className="text-slate-500" /></div>
      </div>
    </div>
  );
}

export default function Login() {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setInfo('');
    try {
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
      } else if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(), password, options: { data: { full_name: name.trim() } },
        });
        if (err) throw err;
        if (!data.session) setInfo('Account created. Check your email to confirm, then sign in.');
      } else {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
        if (err) throw err;
        setInfo('If this email has an account, a reset link has been sent.');
      }
    } catch (err) {
      setError(err.message === 'Invalid login credentials' ? 'Incorrect email or password.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title={mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset password' : 'Sign in'}
      subtitle={mode === 'signup' ? 'The first account becomes the business owner.' : 'Omicra Garment · Manufacturing ERP'}>
      <form onSubmit={submit} className="space-y-4">
        {mode === 'signup' && (
          <Field label="Full name" required htmlFor="name">
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          </Field>
        )}
        <Field label="Email" required htmlFor="email">
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </Field>
        {mode !== 'reset' && (
          <Field label="Password" required htmlFor="password" hint={mode === 'signup' ? 'At least 8 characters' : undefined}>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
              minLength={mode === 'signup' ? 8 : undefined} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
          </Field>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        {info && <Alert tone="success">{info}</Alert>}
        <Button type="submit" variant="primary" className="w-full" loading={busy}>
          {mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}
        </Button>
      </form>
      <div className="mt-5 flex flex-col items-center gap-2 text-sm">
        {mode !== 'signin' && <button type="button" className="text-navy-700 hover:underline" onClick={() => setMode('signin')}>Back to sign in</button>}
        {mode === 'signin' && (
          <>
            <button type="button" className="text-navy-700 hover:underline" onClick={() => setMode('reset')}>Forgot password?</button>
            <button type="button" className="text-slate-500 hover:text-slate-800" onClick={() => setMode('signup')}>New staff member? Create an account</button>
          </>
        )}
      </div>
    </Shell>
  );
}

export function PendingActivation() {
  const { profile, signOut, reloadAccess } = useAuth();
  return (
    <Shell title="Waiting for activation" subtitle={profile?.email}>
      <p className="text-sm text-slate-600">
        Your account has been created. The business owner needs to activate it and assign your role before you can use the system.
      </p>
      <div className="mt-5 flex gap-2">
        <Button className="flex-1" onClick={() => reloadAccess()}>Check again</Button>
        <Button className="flex-1" variant="ghost" onClick={signOut}>Sign out</Button>
      </div>
    </Shell>
  );
}
