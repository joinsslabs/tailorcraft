import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';
import type { userStorage } from './storage';
import { lock, newCode, readCode, unlock } from './syncCrypto';
import { baseOf, canonical, isSaved, merge, sameData, type Base, type Draft, type SyncData } from './syncMerge';

const FORMAT = 1;
const AFTER_CHANGE = 4_000;
const CHECK_EVERY = 120_000;
const KEY = 'sync';

interface Saved {
  code: string;
  vault: string;
  rev: number;
  base: Base;
  at: number;
}
interface Copy {
  vault: string | null;
  rev: number;
  data?: string;
}

export interface SyncState {
  /** 'elsewhere' means another tab is doing the syncing. */
  state: 'checking' | 'off' | 'on' | 'elsewhere';
  /** Whether the account already has a synced copy to join. */
  exists: boolean;
  code: string | null;
  lastAt: number | null;
  busy: boolean;
  error: string | null;
}

interface SyncOptions {
  userId: string;
  pro: boolean;
  store: ReturnType<typeof userStorage>;
  /** Everything as it stands right now. `joining` leaves out the sample resume. */
  collect: (joining: boolean) => SyncData;
  /** Puts merged work on screen and in storage. Returns false if the browser couldn't save it. */
  apply: (data: SyncData, before: SyncData, rescued: Draft | null) => boolean;
  /** Anything that changes when the person's work does. */
  watch: unknown[];
  onNotify: (msg: string) => void;
  /** This device isn't syncing, but the account has a synced copy. */
  onFound: () => void;
}

export function useSync({ userId, pro, store, collect, apply, watch, onNotify, onFound }: SyncOptions) {
  const [status, setStatus] = useState<SyncState>({ state: 'checking', exists: false, code: null, lastAt: null, busy: false, error: null });
  const leader = useRef(false);
  const lastError = useRef<string | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const latest = useRef({ collect, apply, onNotify, onFound, pro });
  useEffect(() => {
    latest.current = { collect, apply, onNotify, onFound, pro };
  });
  const patch = useCallback((change: Partial<SyncState>) => setStatus((s) => ({ ...s, ...change })), []);

  const remember = useCallback(
    (saved: Saved) => {
      // Forgetting where sync had got to could later look like deleting things, so it must be saved.
      if (!store.write(KEY, saved)) throw new Error('This browser’s storage is full, so sync has stopped here. Delete some old applications or saved jobs.');
      patch({ state: 'on', exists: true, code: saved.code, lastAt: saved.at || null, error: null });
    },
    [store, patch]
  );
  const forget = useCallback(() => {
    store.write(KEY, null);
    patch({ state: 'off', code: null, lastAt: null, error: null });
  }, [store, patch]);

  const once = useCallback(async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const saved = store.read<Saved | null>(KEY, null);
      if (!saved) return;
      const copy = await api<Copy>(`/api/sync?${new URLSearchParams({ vault: saved.vault, rev: String(saved.rev) })}`);
      if (copy.vault !== saved.vault && !(copy.vault === null && saved.rev === 0)) {
        forget();
        patch({ exists: copy.vault !== null });
        latest.current.onNotify(
          copy.vault ? 'Sync was restarted on another device. Enter the new code to rejoin.' : 'Sync was turned off on another device. Your work is still here.'
        );
        return;
      }

      let current = saved;
      if (copy.data) {
        const opened = (await unlock(copy.data, saved.code, saved.vault)) as { format: number; data: SyncData } | null;
        if (!opened) throw new Error('The synced copy couldn’t be opened with this device’s code. Your work here is safe.');
        if (opened.format > FORMAT) throw new Error('Your other device has a newer version of the app. Reload this page to update.');
        // From here to the end of this block nothing waits, so no typing can slip in between.
        const joining = saved.rev === 0;
        const here = latest.current.collect(joining);
        const { data, rescued } = merge(here, opened.data, saved.base);
        if ((rescued || !sameData(here, data)) && !latest.current.apply(data, here, rescued)) {
          throw new Error('This browser’s storage is full, so sync has stopped here. Delete some old applications or saved jobs.');
        }
        current = { ...saved, rev: copy.rev, base: baseOf(opened.data), at: Date.now() };
        remember(current);
      }

      const mine = latest.current.collect(false);
      const base = baseOf(mine);
      const changed = Object.keys({ ...base, ...current.base }).some((k) => base[k] !== current.base[k]);
      if (!changed) {
        remember({ ...current, at: Date.now() });
        return;
      }
      try {
        const data = await lock({ format: FORMAT, data: mine }, current.code, current.vault);
        const { rev } = await api<Copy>('/api/sync', { vault: current.vault, rev: current.rev, data });
        remember({ ...current, rev, base, at: Date.now() });
        return;
      } catch (err) {
        // Another device got there first: take in its changes, then try again.
        if (!(err instanceof ApiError && err.code === 'sync_conflict')) throw err;
      }
    }
  }, [store, forget, patch, remember]);

  const syncNow = useCallback((): Promise<void> => {
    if (!leader.current || !latest.current.pro || !store.read<Saved | null>(KEY, null)) return Promise.resolve();
    return (running.current ??= (async () => {
      patch({ busy: true });
      try {
        await once();
        lastError.current = null;
      } catch (err) {
        // Being offline is normal. It catches up on the next check.
        const quiet = err instanceof ApiError && err.code === 'offline';
        const error = quiet ? null : err instanceof Error ? err.message : 'Sync didn’t finish. It will try again.';
        if (error && error !== lastError.current) latest.current.onNotify(error);
        lastError.current = error;
        patch({ error });
      } finally {
        running.current = null;
        patch({ busy: false });
      }
    })());
  }, [once, patch, store]);

  // One tab per browser does the syncing. Otherwise two tabs with different resumes open would keep replacing each other.
  useEffect(() => {
    const stop = new AbortController();
    let release = () => {};
    let waited = false;
    const lead = async () => {
      if (stop.signal.aborted) return;
      leader.current = true;
      const saved = store.read<Saved | null>(KEY, null);
      patch(saved ? { state: 'on', exists: true, code: saved.code, lastAt: saved.at || null } : { state: 'off' });
      if (waited && saved) {
        // The tab that was syncing has closed. If it had a different resume open, that one is kept too.
        const here = latest.current.collect(false);
        const other = store.read<Draft | null>('draft', null);
        if (other && canonical(other) !== canonical(here.draft) && !isSaved(other, here.sessions)) latest.current.apply(here, here, other);
      }
      if (saved) void syncNow();
      else api<Copy>('/api/sync?peek=1').then((c) => {
        patch({ exists: c.vault !== null });
        if (c.vault) latest.current.onFound();
      }, () => {});
      await new Promise<void>((done) => (release = done));
    };
    if (navigator.locks) {
      const waiting = window.setTimeout(() => {
        if (leader.current) return;
        waited = true;
        patch({ state: 'elsewhere' });
      }, 1500);
      navigator.locks.request(`tailorcraftedcv-sync-${userId}`, { signal: stop.signal }, lead).catch(() => {});
      stop.signal.addEventListener('abort', () => window.clearTimeout(waiting));
    } else void lead();
    return () => {
      leader.current = false;
      stop.abort();
      release();
    };
  }, [userId, store, patch, syncNow]);

  // Coming back to the page, leaving it, or being back online are the moments devices drift apart.
  useEffect(() => {
    const now = () => void syncNow();
    const tick = window.setInterval(() => document.visibilityState === 'visible' && now(), CHECK_EVERY);
    document.addEventListener('visibilitychange', now);
    window.addEventListener('online', now);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener('visibilitychange', now);
      window.removeEventListener('online', now);
    };
  }, [syncNow]);

  const { state } = status;
  useEffect(() => {
    if (state !== 'on') return;
    const timer = window.setTimeout(() => void syncNow(), AFTER_CHANGE);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, syncNow, ...watch]);

  /** Starts a new synced copy from this device. */
  const turnOn = async () => {
    const copy = await api<Copy>('/api/sync?peek=1');
    if (copy.vault) {
      patch({ exists: true });
      throw new Error('Sync is already on for your account. Enter its code to join.');
    }
    remember({ code: newCode(), vault: crypto.randomUUID(), rev: 0, base: {}, at: 0 });
    await syncNow();
  };

  const join = async (typed: string) => {
    const code = readCode(typed);
    if (!code) throw new Error('A sync code has 20 letters and numbers. Check it on your other device.');
    const copy = await api<Copy>('/api/sync');
    if (!copy.vault || !copy.data) {
      patch({ exists: false });
      throw new Error('Sync has been turned off on your other device. Turn it on again there, or start here.');
    }
    if (!(await unlock(copy.data, code, copy.vault))) throw new Error('That code doesn’t match. Check it on your other device.');
    remember({ code, vault: copy.vault, rev: 0, base: {}, at: 0 });
    await syncNow();
  };

  const leave = async () => {
    await running.current;
    forget();
  };

  const erase = async () => {
    await running.current;
    await api('/api/sync/delete', {});
    forget();
    patch({ exists: false });
  };

  return { ...status, syncNow, turnOn, join, leave, erase };
}
