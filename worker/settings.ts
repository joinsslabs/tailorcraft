import { themeOrDefault } from '../src/lib/themes';
import type { Env } from './http';

export interface Settings {
  theme: ReturnType<typeof themeOrDefault>;
  /** The notice shown to visitors, or null when the app is open. */
  maintenance: string | null;
}

/** A settings problem should never take the site down, so failures fall back to the defaults. */
export async function readSettings(env: Env): Promise<Settings> {
  let rows: Record<string, string> = {};
  try {
    const { results } = await env.DB.prepare('SELECT key, value FROM settings').all<{
      key: string;
      value: string;
    }>();
    rows = Object.fromEntries(results.map((r) => [r.key, r.value]));
  } catch (err) {
    console.error('Could not read settings', err);
  }
  return { theme: themeOrDefault(rows.theme), maintenance: rows.maintenance ?? null };
}
