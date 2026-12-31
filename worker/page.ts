import type { Env } from './http';
import { readSettings } from './settings';

/** Serves the page with the theme already in it, so visitors never see the wrong colours first. */
export async function themedPage(req: Request, env: Env): Promise<Response> {
  // The file's ETag doesn't change with the theme, so browsers must not revalidate against it.
  const headers = new Headers(req.headers);
  headers.delete('If-None-Match');
  headers.delete('If-Modified-Since');
  const [page, { theme }] = await Promise.all([
    env.ASSETS.fetch(new Request(req.url, { method: req.method, headers })),
    readSettings(env),
  ]);
  if (!page.headers.get('Content-Type')?.includes('text/html')) return page;
  const res = new Response(page.body, page);
  res.headers.delete('ETag');
  res.headers.set('Cache-Control', 'no-cache');
  const set = (name: string, value: string) => ({
    element: (el: Element) => void el.setAttribute(name, value),
  });
  return new HTMLRewriter()
    .on('html', set('data-theme', theme.id))
    .on('meta[name="theme-color"]', set('content', theme.brand))
    .on('link[type="image/svg+xml"]', set('href', `/icons/${theme.id}.svg`))
    .on('link[rel="apple-touch-icon"]', set('href', `/icons/${theme.id}.png`))
    .transform(res);
}
