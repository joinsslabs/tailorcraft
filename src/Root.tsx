import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { LogoMark } from './components/Logo';
import { fetchMe, type User } from './lib/account';
import { api } from './lib/api';
import { navigate, usePath } from './lib/router';
import { Landing } from './pages/Landing';
import { SignIn } from './pages/SignIn';

const App = lazy(() => import('./App'));

const Splash = ({ children }: { children?: ReactNode }) => (
  <div className="splash">
    <LogoMark size={48} />
    {children}
  </div>
);

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Splash>
        <p>Something broke on this page. Your saved work is still in this browser.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload
        </button>
      </Splash>
    );
  }
}

type Session = { state: 'loading' | 'error' } | { state: 'ready'; user: User | null };

/** After Paystack redirects back, records the payment before the account is read. */
async function loadSession(): Promise<User | null> {
  const params = new URLSearchParams(window.location.search);
  const reference = params.get('reference');
  if (params.get('checkout') === 'done' && reference) {
    // If this fails the webhook still grants access, so carry on either way.
    await api('/api/billing/confirm', { reference }).catch(() => {});
    window.history.replaceState(null, '', '/app');
  }
  return fetchMe();
}

let firstLoad: Promise<User | null> | undefined;

export function Root() {
  const path = usePath();
  const [session, setSession] = useState<Session>({ state: 'loading' });

  useEffect(() => {
    (firstLoad ??= loadSession()).then(
      (user) => setSession({ state: 'ready', user }),
      () => setSession({ state: 'error' })
    );
  }, []);

  const user = session.state === 'ready' ? session.user : null;
  const isApp = path === '/app';
  const isSignIn = path === '/signin';

  useEffect(() => {
    if (session.state !== 'ready') return;
    if (isApp && !user) navigate('/signin', true);
    if (isSignIn && user) navigate('/app', true);
  }, [session.state, isApp, isSignIn, user]);

  if (!isApp && !isSignIn) return <Landing user={user} />;
  if (session.state === 'error') {
    return (
      <Splash>
        <p>We couldn't reach your account.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Try again
        </button>
      </Splash>
    );
  }
  if (session.state === 'loading') return <Splash />;
  if (isSignIn) {
    return user ? <Splash /> : <SignIn onSignedIn={(u) => setSession({ state: 'ready', user: u })} />;
  }
  if (!user) return <Splash />;
  return (
    <ErrorBoundary>
      <Suspense fallback={<Splash />}>
        <App
          key={user.id}
          user={user}
          onSignOut={async () => {
            await api('/api/auth/signout', {});
            setSession({ state: 'ready', user: null });
            navigate('/');
          }}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
