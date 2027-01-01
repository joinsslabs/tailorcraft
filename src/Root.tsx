import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { LogoMark } from './components/Logo';
import { fetchMe, type User } from './lib/account';
import './lib/alerts';
import { api, reportError } from './lib/api';
import { navigate, usePath } from './lib/router';
import { Landing } from './pages/Landing';
import { SignIn } from './pages/SignIn';

const App = lazy(() => import('./App'));
const Admin = lazy(() => import('./pages/Admin'));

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
  componentDidCatch(err: Error) {
    reportError(err);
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

type Session = { state: 'loading' | 'error' } | { state: 'ready'; user: User | null; maintenance: string | null };

/** After Paystack redirects back, records the payment before the account is read. */
async function loadSession() {
  const params = new URLSearchParams(window.location.search);
  const reference = params.get('reference');
  if (params.get('checkout') === 'done' && reference) {
    // If this fails the webhook still grants access, so carry on either way.
    await api('/api/billing/confirm', { reference }).catch(() => {});
    window.history.replaceState(null, '', '/app');
  }
  return fetchMe();
}

const TITLES: Record<string, string> = {
  '/': 'TailorCraftedCV: match your resume to the job',
  '/app': 'Your resume | TailorCraftedCV',
  '/signin': 'Sign in | TailorCraftedCV',
  '/admin': 'Admin | TailorCraftedCV',
};

let firstLoad: ReturnType<typeof loadSession> | undefined;

export function Root() {
  const path = usePath();
  const [session, setSession] = useState<Session>({ state: 'loading' });

  useEffect(() => {
    (firstLoad ??= loadSession()).then(
      ({ user, maintenance }) => setSession({ state: 'ready', user, maintenance }),
      () => setSession({ state: 'error' })
    );
  }, []);

  const user = session.state === 'ready' ? session.user : null;
  const maintenance = session.state === 'ready' ? session.maintenance : null;
  const isAdmin = path === '/admin';
  const isApp = path === '/app';
  const isSignIn = path === '/signin';

  useEffect(() => {
    if (session.state !== 'ready') return;
    if (isApp && !user) navigate('/signin', true);
    if (isAdmin && !user) navigate('/signin?next=admin', true);
    if (isSignIn && user) {
      const next = new URLSearchParams(window.location.search).get('next');
      navigate(next === 'admin' ? '/admin' : '/app', true);
    }
  }, [session.state, isApp, isAdmin, isSignIn, user]);

  useEffect(() => {
    document.title = TITLES[path] ?? 'Page not found | TailorCraftedCV';
  }, [path]);

  if (path === '/') return <Landing user={user} />;
  if (!(path in TITLES)) {
    return (
      <Splash>
        <h1>This page doesn’t exist</h1>
        <p>The link may be old or mistyped.</p>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
          Go to the home page
        </button>
      </Splash>
    );
  }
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
    return user ? <Splash /> : <SignIn onSignedIn={(u) => setSession({ state: 'ready', user: u, maintenance })} />;
  }
  if (!user) return <Splash />;
  const signOut = async () => {
    await api('/api/auth/signout', {});
    setSession({ state: 'ready', user: null, maintenance });
    navigate('/');
  };
  if (isAdmin) {
    if (!user.role) {
      return (
        <Splash>
          <p>{user.email} doesn’t have access to this area.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/app')}>
            Go to the app
          </button>
          <button type="button" className="link-button" onClick={signOut}>
            Sign out
          </button>
        </Splash>
      );
    }
    return (
      <ErrorBoundary>
        <Suspense fallback={<Splash />}>
          <Admin user={user} />
        </Suspense>
      </ErrorBoundary>
    );
  }
  if (maintenance && !user.role) {
    return (
      <Splash>
        <h1>TailorCraftedCV is paused</h1>
        <p>{maintenance}</p>
        <p>Your saved work is safe in this browser.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Check again
        </button>
      </Splash>
    );
  }
  return (
    <ErrorBoundary>
      <Suspense fallback={<Splash />}>
        <App
          key={user.id}
          user={user}
          onSignOut={signOut}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
