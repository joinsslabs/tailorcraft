import { useState } from 'react';
import { Check, Copy, RefreshCw, X } from 'lucide-react';
import type { useSync } from '../lib/useSync';
import { Modal } from './Modal';

interface SyncModalProps {
  sync: ReturnType<typeof useSync>;
  pro: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function SyncModal({ sync, pro, onClose, onNotify }: SyncModalProps) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (action: () => Promise<void>, done?: string) => async () => {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (done) onNotify(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const copyCode = async () => {
    await navigator.clipboard.writeText(sync.code!).catch(() => {
      throw new Error('Your browser blocked copying. Select the code and copy it yourself.');
    });
  };
  const startOver = async () => {
    if (!window.confirm('Start again with a new code? The synced copy is replaced with what’s on this device. Your other devices keep their work and need the new code.')) return;
    await sync.erase();
    await sync.turnOn();
  };
  const removeAll = async () => {
    if (!window.confirm('Turn off sync on all your devices and delete the synced copy? Each device keeps the work it has now.')) return;
    await sync.erase();
    onNotify('Sync is off and the synced copy is deleted');
  };
  const problem = error ?? sync.error;

  return (
    <Modal label="Sync across devices" className="sync-modal" onClose={onClose}>
      <div className="modal-header">
        <div className="modal-title-wrap">
          <h3>Sync across devices</h3>
          <span className="pro-badge">PRO</span>
        </div>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      {problem && (
        <div className="modal-error" role="alert">
          {problem}
        </div>
      )}

      {sync.state === 'checking' ? (
        <p role="status">Checking…</p>
      ) : sync.state === 'elsewhere' ? (
        <p>The app is open in another tab, and that tab looks after sync. Change sync there, or close it and come back here.</p>
      ) : sync.state === 'on' ? (
        <>
          <div className="sync-code">
            <p>{pro ? 'Your sync code' : 'Sync is paused because your Pro has ended'}</p>
            <code>{sync.code}</code>
            <div>
              <button type="button" className="btn btn-accent" onClick={run(copyCode, 'Sync code copied')}>
                <Copy size={16} /> Copy code
              </button>
              {pro && (
                <button type="button" className="btn track-ghost" disabled={sync.busy} onClick={() => void sync.syncNow()}>
                  <RefreshCw size={16} /> {sync.busy ? 'Syncing…' : 'Sync now'}
                </button>
              )}
            </div>
            <p role="status">{sync.lastAt ? `Last synced ${new Date(sync.lastAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : 'Not synced yet'}</p>
          </div>
          <ol>
            <li>Sign in on your other phone or computer with the same email.</li>
            <li>Open the account menu and choose Sync across devices.</li>
            <li>Enter this code.</li>
          </ol>
          <p>Keep the code somewhere safe. Without it, and without a device that’s already synced, nobody can open the synced copy, including us.</p>
          <div className="sync-off">
            <button
              type="button"
              className="link-button"
              disabled={busy}
              onClick={run(async () => {
                if (window.confirm('Stop syncing on this device? Your work stays here, and your other devices carry on.')) await sync.leave();
              })}
            >
              Stop on this device
            </button>
            <button type="button" className="link-button" disabled={busy} onClick={run(removeAll)}>
              Turn off everywhere and delete the copy
            </button>
          </div>
        </>
      ) : sync.exists ? (
        <>
          <p>Your account has work synced from another device. Enter its code to bring it here. Anything already on this device is kept and added.</p>
          {pro && (
            <form
              className="sync-join"
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => sync.join(typed), 'This device is now synced')();
              }}
            >
              <label htmlFor="sync-code">Sync code</label>
              <input id="sync-code" className="input-base" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXXX-XXXXX-XXXXX-XXXXX" value={typed} onChange={(e) => setTyped(e.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={busy || !typed.trim()}>
                {busy ? 'Opening…' : 'Sync this device'}
              </button>
            </form>
          )}
          <p>The code is on your other device, in the account menu under Sync across devices.</p>
          <div className="sync-off">
            {pro && (
              <button type="button" className="link-button" disabled={busy} onClick={run(startOver)}>
                I’ve lost the code
              </button>
            )}
            <button type="button" className="link-button" disabled={busy} onClick={run(removeAll)}>
              Delete the synced copy
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="sync-lead">Find a job on your phone and finish applying on your laptop.</p>
          <ul>
            {[
              'Your resume, applications, saved jobs, answers and interview prep stay the same on every device.',
              'Everything is locked on this device before it leaves. Only your sync code opens it, and we never see the code.',
              'Your AI key isn’t synced.',
              'You can turn it off and delete the copy at any time.',
            ].map((t) => (
              <li key={t}>
                <Check size={17} /> {t}
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-accent" disabled={busy || !pro} onClick={run(sync.turnOn)}>
            {busy ? 'Turning on…' : 'Turn on sync'}
          </button>
          <p>Until you do, your work stays only in this browser.</p>
        </>
      )}
    </Modal>
  );
}
