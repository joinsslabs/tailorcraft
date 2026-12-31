import { currentUser, publicUser, purgeExpired, requestCode, signOut, verifyCode } from './auth';
import { checkout, confirm, manage, planInfo, webhook } from './billing';
import { HttpError, json, type Env } from './http';
import { autofillScript, fetchJob, searchJobs } from './jobs';

type Handler = (req: Request, env: Env) => Promise<Response>;

const routes: Record<string, Handler> = {
  'GET /api/me': async (req, env) => {
    const user = await currentUser(req, env);
    return json({ user: user && publicUser(env, user) });
  },
  'POST /api/auth/request': requestCode,
  'POST /api/auth/verify': verifyCode,
  'POST /api/auth/signout': signOut,
  'GET /api/billing/plan': (_req, env) => planInfo(env),
  'POST /api/billing/checkout': checkout,
  'POST /api/billing/confirm': confirm,
  'POST /api/billing/manage': manage,
  'POST /api/billing/webhook': webhook,
  'GET /api/fetch-job': fetchJob,
  'GET /api/search-jobs': searchJobs,
  'GET /api/autofill-script': autofillScript,
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const handler = routes[`${req.method} ${url.pathname}`];
    try {
      if (!handler) throw new HttpError(404, 'Not found.');
      // Browsers always send Origin on cross-site POSTs. The webhook authenticates by signature.
      const origin = req.headers.get('Origin');
      if (req.method === 'POST' && origin && origin !== url.origin) {
        throw new HttpError(403, 'Cross-site request refused.');
      }
      return await handler(req, env);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message, code: err.code }, err.status);
      console.error(err);
      return json({ error: 'Something went wrong. Please try again.', code: 'error' }, 500);
    }
  },
  async scheduled(_event, env) {
    await purgeExpired(env);
  },
} satisfies ExportedHandler<Env>;
