import {
  auditEntries,
  cleanUp,
  inviteAdmin,
  overview,
  removeAdmin,
  reportError,
  setMaintenance,
  setTheme,
} from './admin';
import { getAlerts, saveAlerts, sendSample, stopAlerts } from './alerts';
import { auditError } from './audit';
import { currentUser, publicUser, requestCode, signOut, verifyCode } from './auth';
import { checkout, confirm, manage, planInfo, webhook } from './billing';
import { inviteFriend } from './friends';
import { HttpError, json, type Env } from './http';
import { autofillScript, fetchJob, searchJobs } from './jobs';
import { themedPage } from './page';
import { readSettings } from './settings';
import { deleteSync, getSync, saveSync } from './sync';

type Handler = (req: Request, env: Env) => Promise<Response>;

const routes: Record<string, Handler> = {
  'GET /api/me': async (req, env) => {
    const [user, settings] = await Promise.all([currentUser(req, env), readSettings(env)]);
    return json({
      user: user && publicUser(env, user),
      theme: settings.theme.id,
      maintenance: settings.maintenance,
    });
  },
  'POST /api/auth/request': requestCode,
  'POST /api/auth/verify': verifyCode,
  'POST /api/auth/signout': signOut,
  'GET /api/billing/plan': (_req, env) => planInfo(env),
  'POST /api/billing/checkout': checkout,
  'POST /api/billing/confirm': confirm,
  'POST /api/billing/manage': manage,
  'POST /api/billing/webhook': webhook,
  'POST /api/errors': reportError,
  'GET /api/admin/overview': overview,
  'GET /api/admin/audit': auditEntries,
  'POST /api/admin/theme': setTheme,
  'POST /api/admin/maintenance': setMaintenance,
  'POST /api/admin/clean-up': cleanUp,
  'POST /api/admin/invite': inviteAdmin,
  'POST /api/admin/remove': removeAdmin,
  'POST /api/friends/invite': inviteFriend,
  'GET /api/fetch-job': fetchJob,
  'GET /api/search-jobs': searchJobs,
  'GET /api/autofill-script': autofillScript,
  'GET /api/sync': getSync,
  'POST /api/sync': saveSync,
  'POST /api/sync/delete': deleteSync,
  'GET /api/alerts': getAlerts,
  'POST /api/alerts': saveAlerts,
  'POST /api/alerts/sample': sendSample,
  'GET /api/alerts/stop': stopAlerts,
  'POST /api/alerts/stop': stopAlerts,
};

/** Paused during maintenance. Sign-in, cancelling and payments already under way keep working. */
const PAUSED = new Set([
  'POST /api/billing/checkout',
  'GET /api/fetch-job',
  'GET /api/search-jobs',
  'GET /api/autofill-script',
  'POST /api/alerts/sample',
]);

async function refuseIfPaused(req: Request, env: Env) {
  const { maintenance } = await readSettings(env);
  if (!maintenance) return;
  const user = await currentUser(req, env);
  if (!user || !publicUser(env, user).role) throw new HttpError(503, maintenance, 'maintenance');
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/api/')) return themedPage(req, env);
  const route = `${req.method} ${url.pathname}`;
  const handler = routes[route];
  try {
    if (!handler) throw new HttpError(404, 'Not found.');
    // Browsers always send Origin on cross-site POSTs. The webhook authenticates by signature.
    const origin = req.headers.get('Origin');
    if (req.method === 'POST' && origin && origin !== url.origin) {
      throw new HttpError(403, 'Cross-site request refused.');
    }
    if (PAUSED.has(route)) await refuseIfPaused(req, env);
    return await handler(req, env);
  } catch (err) {
    if (err instanceof HttpError) {
      if (err.status >= 500 && err.code !== 'maintenance') {
        await auditError(env, `${route}: ${err.message}`, req);
      }
      return json({ error: err.message, code: err.code }, err.status);
    }
    console.error(err);
    await auditError(env, `${route}: ${err instanceof Error ? err.message : String(err)}`, req);
    return json({ error: 'Something went wrong. Please try again.', code: 'error' }, 500);
  }
}
