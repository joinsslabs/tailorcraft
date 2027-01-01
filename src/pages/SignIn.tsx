import { useState } from 'react';
import { Skyline } from '../components/CityArt';
import { Logo } from '../components/Logo';
import type { User } from '../lib/account';
import { api, ApiError } from '../lib/api';
import { clearInvited, invitedBy } from '../lib/invited';
import { navigate } from '../lib/router';

export function SignIn({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!challenge) {
        const res = await api<{ challenge: string }>('/api/auth/request', { email });
        setChallenge(res.challenge);
      } else {
        const { user } = await api<{ user: User }>('/api/auth/verify', { challenge, code, via: invitedBy() ?? undefined });
        clearInvited();
        onSignedIn(user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      if (err instanceof ApiError && err.code === 'code_expired') {
        setChallenge(null);
        setCode('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="signin">
      <Skyline />
      <a
        href="/"
        className="signin-brand"
        onClick={(e) => {
          e.preventDefault();
          navigate('/');
        }}
      >
        <Logo size={36} />
      </a>
      <main className="signin-panel">
        <h1>{challenge ? 'Check your email' : 'Sign in to TailorCraftedCV'}</h1>
        <p>
          {challenge
            ? `We sent an 8-digit code to ${email.trim()}. It works for 10 minutes.`
            : 'Enter your email and we’ll send you a code. New here? This creates your account.'}
        </p>
        <form onSubmit={submit}>
          {challenge ? (
            <>
              <label htmlFor="code">Sign-in code</label>
              <input
                key="code"
                id="code"
                className="signin-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={12}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </>
          ) : (
            <>
              <label htmlFor="email">Email</label>
              <input
                key="email"
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </>
          )}
          {error && (
            <div className="modal-error" role="alert">
              {error}
            </div>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'One moment…' : challenge ? 'Sign in' : 'Email me a code'}
          </button>
        </form>
        {challenge && (
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setChallenge(null);
              setCode('');
              setError(null);
            }}
          >
            Use another email or send a new code
          </button>
        )}
      </main>
    </div>
  );
}
