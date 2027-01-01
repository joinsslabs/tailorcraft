import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { openBillingPortal, type User } from '../lib/account';
import { navigate } from '../lib/router';
import type { SyncState } from '../lib/useSync';

interface AccountMenuProps {
  user: User;
  sync: SyncState;
  onSync: () => void;
  onUpgrade: () => void;
  onGuide: () => void;
  onInvite: () => void;
  onSignOut: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AccountMenu({ user, sync, onSync, onUpgrade, onGuide, onInvite, onSignOut, onNotify }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const run = (action: () => Promise<void>) => async () => {
    setOpen(false);
    try {
      await action();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Something went wrong.');
    }
  };

  const sub = user.subscription;
  const until = sub && new Date(sub.paidUntil).toLocaleDateString();

  return (
    <div
      className="export-dropdown"
      ref={ref}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
    >
      <button
        type="button"
        className="btn-topbar"
        aria-expanded={open}
        aria-label="Account"
        onClick={() => setOpen(!open)}
      >
        <span className="avatar">{user.email[0].toUpperCase()}</span>
        {user.pro && <span className="pro-badge-sm">PRO</span>}
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="export-menu">
          <div className="account-email">
            <strong>{user.email}</strong>
            <span>
              {!user.pro
                ? 'Free plan'
                : sub && sub.status !== 'active'
                  ? `Pro until ${until}`
                  : 'Pro plan'}
            </span>
          </div>
          <div className="export-menu-sep" />
          {!user.pro && (
            <button
              type="button"
              className="export-menu-item"
              onClick={() => {
                setOpen(false);
                onUpgrade();
              }}
            >
              <strong>Get Pro</strong>
            </button>
          )}
          <button
            type="button"
            className="export-menu-item"
            onClick={() => {
              setOpen(false);
              onSync();
            }}
          >
            <strong>
              Sync across devices {!user.pro && <span className="pro-badge-sm">PRO</span>}
            </strong>
            {user.pro && sync.state !== 'checking' && (
              <span>{sync.error ? 'Needs your attention' : sync.state === 'on' ? 'On' : sync.state === 'elsewhere' ? 'In another tab' : sync.exists ? 'Enter your code to join' : 'Off'}</span>
            )}
          </button>
          <button
            type="button"
            className="export-menu-item"
            onClick={() => {
              setOpen(false);
              onGuide();
            }}
          >
            <strong>Getting started guide</strong>
          </button>
          <button
            type="button"
            className="export-menu-item"
            onClick={() => {
              setOpen(false);
              onInvite();
            }}
          >
            <strong>Invite a friend</strong>
          </button>
          {sub && (
            <button type="button" className="export-menu-item" onClick={run(openBillingPortal)}>
              <strong>Manage or cancel subscription</strong>
            </button>
          )}
          {user.role && (
            <button
              type="button"
              className="export-menu-item"
              onClick={() => navigate('/admin')}
            >
              <strong>Admin</strong>
            </button>
          )}
          <button type="button" className="export-menu-item" onClick={run(onSignOut)}>
            <strong>Sign out</strong>
          </button>
        </div>
      )}
    </div>
  );
}
