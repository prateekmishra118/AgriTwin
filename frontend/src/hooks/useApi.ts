import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError } from '@/services/api';
import type { ApiClientError } from '@/services/api';

interface ApiState<T> {
  data: T | null;
  error: ApiClientError | null;
  loading: boolean;
}

export function useApi<T>(fetcher: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<ApiState<T>>({ data: null, error: null, loading: true });
  const [reloadToken, setReloadToken] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true }));
    fetcherRef
      .current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, error: null, loading: false });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setState((s) => ({ data: s.data, error: toApiError(err), loading: false }));
      });
    return () => controller.abort();
  }, [...deps, reloadToken]);

  const reload = useCallback(() => setReloadToken((t) => t + 1), []);
  return { ...state, reload };
}
