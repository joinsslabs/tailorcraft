import { useState } from 'react';
import { Mail, Trash2 } from 'lucide-react';
import { COUNTRIES } from '../engine/jobFinder';
import { PLACES, sendSample, type Alerts, type AlertSearch } from '../lib/alerts';

interface AlertsPanelProps {
  alerts: Alerts | null;
  onSave: (searches: AlertSearch[], every: Alerts['every'], on: boolean) => Promise<void>;
  onSearch: (search: AlertSearch) => void;
  onFind: () => void;
  onNotify: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const when = (at: number) => new Date(at).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' });

export function AlertsPanel({ alerts, onSave, onSearch, onFind, onNotify, onError }: AlertsPanelProps) {
  const [busy, setBusy] = useState(false);
  if (!alerts) return <div className="finder-empty" role="status">Loading your alerts…</div>;
  const { searches, every, next, canEmail } = alerts;
  if (!searches.length) {
    return (
      <div className="finder-empty">
        <h4>Let new jobs come to you</h4>
        <p>Search for a role, then choose “Email me new ones”. You’ll hear about new jobs around 7am.</p>
        <button type="button" className="btn btn-primary" onClick={onFind}>
          Find jobs
        </button>
      </div>
    );
  }

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    onError(null);
    try {
      await action();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const on = next !== null;

  return (
    <div className="alerts">
      <div className="compare-verdict">
        <div>
          <strong>{on ? 'Job alerts are on' : 'Job alerts are off'}</strong>
          <p>
            {!canEmail
              ? 'Email isn’t set up on this site yet. Your alerts are saved and will start once it is.'
              : on
                ? `Next check: ${when(next)}. You only get an email when there’s something new.`
                : 'Your alerts are saved. Turn them on to get new jobs by email.'}
          </p>
        </div>
        <div className="track-adds">
          <button type="button" className={`btn ${on ? 'track-ghost' : 'btn-accent'}`} disabled={busy} onClick={() => run(() => onSave(searches, every, !on))}>
            {on ? 'Turn off' : 'Turn on'}
          </button>
          {canEmail && (
            <button
              type="button"
              className="btn track-ghost"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await sendSample();
                  onNotify('Sample sent. Check your inbox, and your spam folder.');
                })
              }
            >
              <Mail size={16} /> {busy ? 'Working…' : 'Send me a sample'}
            </button>
          )}
        </div>
      </div>

      <label className="alerts-every">
        How often
        <select className="select-sm" value={every} disabled={busy} onChange={(e) => run(() => onSave(searches, e.target.value as Alerts['every'], on))}>
          <option value="day">Every day</option>
          <option value="week">Mondays only</option>
        </select>
      </label>

      <ul>
        {searches.map((s) => (
          <li key={`${s.q}|${s.country}|${s.place}`}>
            <button type="button" className="alerts-search" onClick={() => onSearch(s)}>
              <strong>{s.q}</strong>
              <span>
                {COUNTRIES.find((c) => c.code === s.country)?.name ?? 'Any country'}. {PLACES[s.place]}
              </span>
            </button>
            <button type="button" className="btn-icon-close" aria-label={`Remove alert for ${s.q}`} disabled={busy} onClick={() => run(() => onSave(searches.filter((o) => o !== s), every, on))}>
              <Trash2 size={17} />
            </button>
          </li>
        ))}
      </ul>
      <p className="alerts-note">Our server keeps these searches so it can run them for you. Your resume isn’t sent, so match scores show once you open a job here.</p>
    </div>
  );
}
