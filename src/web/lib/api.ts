export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: {
      accept: 'application/json',
      // required by the server's CSRF check on every write
      ...(method !== 'GET' && { 'x-wren': '1' }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? 'request_failed', data?.message);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Wrong email or password.',
  too_many_attempts: 'Too many attempts. Wait a few minutes and try again.',
  invalid_setup_token: 'That setup token is not right. Check the server logs.',
  already_set_up: 'Wren is already set up. Sign in instead.',
  missing_send_permission: "You don't have permission to send from that mailbox.",
  no_provider: 'No mail provider is set up yet. An admin can add one in Settings.',
  too_many_recipients: 'Too many recipients (100 at most).',
  smtp_unavailable: 'SMTP is not available on this server.',
  imap_unavailable: 'IMAP polling is not available on this deployment (Docker only).',
  folder_exists: 'A folder with that name already exists.',
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (MESSAGES[err.code]) return MESSAGES[err.code] as string;
    // these carry a human-readable reason from the server (validation, provider errors)
    if (['invalid_input', 'invalid_header', 'send_failed'].includes(err.code) && err.message) {
      return err.code === 'send_failed' ? `Not sent. ${err.message}` : err.message;
    }
    return 'Something went wrong.';
  }
  return 'Network error. Check your connection.';
}
