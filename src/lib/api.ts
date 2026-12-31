export class ApiError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

/** Sends a crash to the admin error log. Never includes resume content, and never throws. */
export function reportError(err: unknown) {
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  api('/api/errors', { message, path: window.location.pathname }).catch(() => {});
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('You appear to be offline. Check your connection and try again.', 'offline');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new ApiError(data?.error || 'Something went wrong. Please try again.', data?.code || 'error');
  }
  return data as T;
}
