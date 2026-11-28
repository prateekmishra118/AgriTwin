import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, api } from './api';

function mockFetch(response: Partial<Response> & { json: () => Promise<unknown> }) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 200, ...response }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('unwraps the data field of a successful response', async () => {
    mockFetch({ json: async () => ({ success: true, message: 'ok', data: { value: 7 } }) });
    await expect(api.get<{ value: number }>('/x')).resolves.toEqual({ value: 7 });
  });

  it('throws an ApiClientError carrying the server message, status and field errors', async () => {
    mockFetch({
      status: 400,
      json: async () => ({ success: false, message: 'Validation failed.', errors: [{ field: 'speed', message: 'Too big' }] })
    });
    try {
      await api.post('/simulator/speed', { speed: 99 });
      throw new Error('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      const e = err as ApiClientError;
      expect(e.status).toBe(400);
      expect(e.kind).toBe('http');
      expect(e.message).toBe('Validation failed.');
      expect(e.fieldErrors?.[0].field).toBe('speed');
    }
  });

  it('reports an unreachable backend as a network error with a helpful message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api.get('/x')).rejects.toMatchObject({ kind: 'network' });
    await expect(api.get('/x')).rejects.toThrow(/Cannot reach the AgriTwin backend/);
  });

  it('reports a non-JSON response as a parse error', async () => {
    mockFetch({
      status: 502,
      json: async () => {
        throw new Error('bad json');
      }
    });
    await expect(api.get('/x')).rejects.toMatchObject({ kind: 'parse', status: 502 });
  });

  it('sends JSON bodies with POST requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 200, json: async () => ({ success: true, message: 'ok', data: null }) });
    vi.stubGlobal('fetch', fetchMock);
    await api.post('/irrigation', { action: 'STOP', plotId: 'p1' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/irrigation');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ action: 'STOP', plotId: 'p1' });
  });
});
