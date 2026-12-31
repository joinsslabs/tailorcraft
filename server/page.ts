import type { Env } from './http';
import { readSettings } from './settings';

/** The address written in index.html's link preview tags. Previews only work with full addresses. */
const PREVIEW_ADDRESS = 'https://tailorcraftedcv.web.app';

/** Pages the app knows (see TITLES in src/Root.tsx). Anything else shows its "doesn't exist" page. */
const PAGES = new Set(['/', '/app', '/signin', '/admin']);

/** Serves the page with the theme already in it, so visitors never see the wrong colours first. */
export async function themedPage(req: Request, env: Env): Promise<Response> {
  const { pathname, search, origin } = new URL(req.url);
  // Sessions and saved resumes belong to one address, so everyone is kept on the main one.
  if (env.SITE_URL && origin !== env.SITE_URL) {
    return new Response(null, { status: 302, headers: { Location: env.SITE_URL + pathname + search } });
  }
  // Hosting serves real files itself, so a file name that reaches here doesn't exist.
  if (/\.\w+$/.test(pathname)) return new Response('Not found', { status: 404 });
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return new Response(null, { status: 302, headers: { Location: origin + pathname.replace(/\/+$/, '') + search } });
  }
  const { theme } = await readSettings(env);
  const page = env.SITE_URL ? env.PAGE.replaceAll(PREVIEW_ADDRESS, env.SITE_URL) : env.PAGE;
  const html = page.replace('<html ', `<html data-theme="${theme.id}" `)
    .replace(/(<meta name="theme-color" content=")[^"]*/, `$1${theme.brand}`)
    .replace('href="/favicon.svg"', `href="/icons/${theme.id}.svg"`)
    .replace('href="/apple-touch-icon.png"', `href="/icons/${theme.id}.png"`);
  return new Response(html, {
    status: PAGES.has(pathname) ? 200 : 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // A short shared cache keeps the site quick. A new theme can take a minute to reach everyone.
      'Cache-Control': 'public, max-age=0, s-maxage=60',
    },
  });
}
