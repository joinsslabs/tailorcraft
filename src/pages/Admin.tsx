import { useCallback, useEffect, useState } from 'react';
import { Logo } from '../components/Logo';
import type { User } from '../lib/account';
import { api } from '../lib/api';
import { navigate } from '../lib/router';
import { applyTheme, currentTheme } from '../lib/theme';
import { THEMES, type ThemeId } from '../lib/themes';

interface Overview {
  owner: boolean;
  ownerEmail: string;
  maintenance: string | null;
  admins: { email: string; invitedAt: number }[];
  counts: { accounts: number; subscribers: number; signIns: number; errors: number };
  emailReady: boolean;
  paymentsReady: boolean;
}

interface Entry {
  id: string;
  at: number;
  kind: string;
  actor: string | null;
  detail: string;
  location: string | null;
}

const KINDS = [
  { id: '', label: 'All' },
  { id: 'signin', label: 'Sign-ins' },
  { id: 'admin', label: 'Admin changes' },
  { id: 'billing', label: 'Billing' },
  { id: 'error', label: 'Errors' },
];

const when = (at: number) =>
  new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

function AuditLog({ version }: { version: number }) {
  const [kind, setKind] = useState('');
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (before?: string) =>
      api<{ entries: Entry[]; more: boolean }>(
        `/api/admin/audit?kind=${kind}${before ? `&before=${before}` : ''}`
      ),
    [kind]
  );

  useEffect(() => {
    let current = true;
    load().then(
      (res) => {
        if (!current) return;
        setEntries(res.entries);
        setMore(res.more);
        setError(null);
      },
      (err) => current && setError(messageOf(err))
    );
    return () => {
      current = false;
    };
  }, [load, version]);

  const loadOlder = async () => {
    try {
      const res = await load(entries?.at(-1)?.id);
      setEntries((prev) => [...(prev ?? []), ...res.entries]);
      setMore(res.more);
    } catch (err) {
      setError(messageOf(err));
    }
  };

  return (
    <section className="admin-log">
      <h2>Audit log</h2>
      <div className="admin-filters">
        {KINDS.map((k) => (
          <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
            {k.label}
          </button>
        ))}
      </div>
      {error && (
        <div className="modal-error" role="alert">
          {error}
        </div>
      )}
      {entries?.length === 0 && <p className="admin-note">Nothing recorded here yet.</p>}
      {!!entries?.length && (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>What happened</th>
              <th>Who</th>
              <th>Location</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className={e.kind === 'error' ? 'is-error' : undefined}>
                <td>{when(e.at)}</td>
                <td>{e.detail}</td>
                <td>{e.actor ?? 'Not signed in'}</td>
                <td>{e.location ?? 'Unknown'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more && (
        <button type="button" className="btn btn-quiet" onClick={loadOlder}>
          Show older entries
        </button>
      )}
    </section>
  );
}

export default function Admin({ user }: { user: User }) {
  const [data, setData] = useState<Overview | null>(null);
  const [version, setVersion] = useState(0);
  const [theme, setTheme] = useState(currentTheme);
  const [notice, setNotice] = useState('');
  const [invitee, setInvitee] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; failed: boolean } | null>(null);

  useEffect(() => {
    api<Overview>('/api/admin/overview').then(setData, (err) =>
      setStatus({ text: messageOf(err), failed: true })
    );
  }, [version]);

  /** Runs one change, reports the outcome and refreshes the page's data and log. */
  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ text: await action(), failed: false });
    } catch (err) {
      setStatus({ text: messageOf(err), failed: true });
    } finally {
      setBusy(false);
      setVersion((v) => v + 1);
    }
  };

  const chooseTheme = (id: ThemeId, name: string) =>
    run(async () => {
      const previous = theme;
      setTheme(id);
      applyTheme(id);
      try {
        await api('/api/admin/theme', { theme: id });
      } catch (err) {
        setTheme(previous);
        applyTheme(previous);
        throw err;
      }
      return `The site now uses ${name}.`;
    });

  const toggleMaintenance = (on: boolean) =>
    run(async () => {
      await api('/api/admin/maintenance', { on, message: notice });
      return on ? 'Maintenance mode is on.' : 'Maintenance mode is off. The app is open again.';
    });

  return (
    <div className="admin">
      <header className="site-nav">
        <Logo size={32} />
        <nav>
          <span className="admin-who">{user.email}</span>
          <a
            className="btn btn-outline"
            href="/app"
            onClick={(e) => {
              e.preventDefault();
              navigate('/app');
            }}
          >
            Back to the app
          </a>
        </nav>
      </header>
      <main>
        <h1>Admin</h1>
        <div role="status">
          {status && <div className={status.failed ? 'modal-error' : 'admin-ok'}>{status.text}</div>}
        </div>
        {data && (
          <>
            <dl className="admin-counts">
              <div>
                <dt>Accounts</dt>
                <dd>{data.counts.accounts}</dd>
              </div>
              <div>
                <dt>Paying subscribers</dt>
                <dd>{data.counts.subscribers}</dd>
              </div>
              <div>
                <dt>Sign-in events, last 24 hours</dt>
                <dd>{data.counts.signIns}</dd>
              </div>
              <div>
                <dt>Errors, last 24 hours</dt>
                <dd>{data.counts.errors}</dd>
              </div>
            </dl>
            <div className="admin-grid">
              <section>
                <h2>Maintenance</h2>
                {data.maintenance ? (
                  <>
                    <p>The app is paused for everyone except admins. Visitors see: “{data.maintenance}”</p>
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => toggleMaintenance(false)}>
                      Open the app again
                    </button>
                  </>
                ) : (
                  <>
                    <label htmlFor="notice">Message for visitors (optional)</label>
                    <textarea
                      id="notice"
                      className="textarea-base"
                      rows={2}
                      maxLength={300}
                      placeholder="We’re making some improvements. Please check back soon."
                      value={notice}
                      onChange={(e) => setNotice(e.target.value)}
                    />
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => toggleMaintenance(true)}>
                      Pause the app
                    </button>
                  </>
                )}
                <p className="admin-note">
                  Sign-in email: {data.emailReady ? 'connected' : 'not connected'}. Payments:{' '}
                  {data.paymentsReady ? 'connected' : 'not connected'}.
                </p>
                <button
                  type="button"
                  className="link-button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const { removed } = await api<{ removed: number }>('/api/admin/clean-up', {});
                      return `Cleared ${removed} expired records.`;
                    })
                  }
                >
                  Clear expired codes and sessions
                </button>
              </section>

              <section>
                <h2>Theme</h2>
                <div className="theme-list" role="radiogroup" aria-label="Site theme">
                  {THEMES.map((t) => (
                    <label key={t.id} className="theme-option">
                      <input
                        type="radio"
                        name="theme"
                        checked={theme === t.id}
                        disabled={busy}
                        onChange={() => chooseTheme(t.id, t.name)}
                      />
                      <img src={`/icons/${t.id}.svg`} width={32} height={32} alt="" />
                      <span>{t.name}</span>
                    </label>
                  ))}
                </div>
              </section>

              <section>
                <h2>People with access</h2>
                <ul className="admin-people">
                  <li>
                    <span>{data.ownerEmail}</span>
                    <em>Owner</em>
                  </li>
                  {data.admins.map((a) => (
                    <li key={a.email}>
                      <span>{a.email}</span>
                      {data.owner ? (
                        <button
                          type="button"
                          className="link-button"
                          aria-label={`Remove ${a.email}`}
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await api('/api/admin/remove', { email: a.email });
                              return `${a.email} no longer has access.`;
                            })
                          }
                        >
                          Remove
                        </button>
                      ) : (
                        <em>Admin</em>
                      )}
                    </li>
                  ))}
                </ul>
                {data.owner ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      run(async () => {
                        const res = await api<{ email: string; emailed: boolean }>('/api/admin/invite', { email: invitee });
                        setInvitee('');
                        return res.emailed
                          ? `Invited ${res.email}. We’ve emailed them a link.`
                          : `${res.email} now has access, but the email didn’t send. Ask them to sign in at ${window.location.origin}/admin.`;
                      });
                    }}
                  >
                    <label htmlFor="invitee">Invite someone by email</label>
                    <input
                      id="invitee"
                      type="email"
                      className="input-base"
                      required
                      value={invitee}
                      onChange={(e) => setInvitee(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary" disabled={busy}>
                      Send invite
                    </button>
                  </form>
                ) : (
                  <p className="admin-note">Only the owner can invite or remove people.</p>
                )}
              </section>
            </div>
          </>
        )}
        <AuditLog version={version} />
      </main>
    </div>
  );
}
