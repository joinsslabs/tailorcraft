import { themeOrDefault } from '../src/lib/themes';
import type { Env } from './http';

export interface Settings {
  theme: ReturnType<typeof themeOrDefault>;
  /** The notice shown to visitors, or null when the app is open. */
  maintenance: string | null;
}

export const settingsDoc = (env: Env) => env.db.doc('settings/site');

/** A settings problem should never take the site down, so failures fall back to the defaults. */
export async function readSettings(env: Env): Promise<Settings> {
  let saved: { theme?: string; maintenance?: string | null } = {};
  try {
    saved = (await settingsDoc(env).get()).data() ?? {};
  } catch (err) {
    console.error('Could not read settings', err);
  }
  return { theme: themeOrDefault(saved.theme), maintenance: saved.maintenance ?? null };
}
