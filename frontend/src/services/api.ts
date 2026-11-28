const API_BASE = '/api';

export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'parse';

export class ApiClientError extends Error {
  status: number;
  kind: ApiErrorKind;
  fieldErrors?: Array<{ field: string; message: string }>;

  constructor(message: string, status: number, kind: ApiErrorKind, fieldErrors?: Array<{ field: string; message: string }>) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.kind = kind;
    this.fieldErrors = fieldErrors;
  }
}

interface RequestInitLite {
  method?: 'GET' | 'POST';
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

async function request<T>(path: string, init: RequestInitLite = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 15000);
  const onExternalAbort = () => controller.abort();
  init.signal?.addEventListener('abort', onExternalAbort);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: init.method ?? 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal
    });
  } catch (err) {
    if (init.signal?.aborted) throw err;
    if (controller.signal.aborted) {
      throw new ApiClientError('The request timed out. The backend may be busy or unreachable.', 0, 'timeout');
    }
    throw new ApiClientError(
      'Cannot reach the AgriTwin backend. Check that it is running (default: http://localhost:4000).',
      0,
      'network'
    );
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', onExternalAbort);
  }

  let payload: { success?: boolean; message?: string; data?: T; errors?: Array<{ field: string; message: string }> };
  try {
    payload = await response.json();
  } catch {
    throw new ApiClientError(`Unexpected response from the server (status ${response.status}).`, response.status, 'parse');
  }

  if (!payload.success) {
    throw new ApiClientError(payload.message || 'The request failed.', response.status, 'http', payload.errors);
  }
  return payload.data as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body ?? {} })
};

export function toApiError(err: unknown): ApiClientError {
  if (err instanceof ApiClientError) return err;
  return new ApiClientError(err instanceof Error ? err.message : 'Unexpected error.', 0, 'network');
}
