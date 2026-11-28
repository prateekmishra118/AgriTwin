import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiClientError, toApiError } from '@/services/api';
import { getTwinState, initializeTwin as initializeTwinRequest } from '@/services/endpoints';
import { getSocket } from '@/services/socket';
import type { SimulatorStatus, Toast, TwinSnapshot } from '@/types/api';

export type ConnectionState = 'connecting' | 'live' | 'offline';

export interface TwinContextValue {
  snapshot: TwinSnapshot | null;
  connection: ConnectionState;
  loadError: ApiClientError | null;
  loading: boolean;
  lastSyncAt: number | null;
  alertsVersion: number;
  toasts: Toast[];
  pushToast: (level: Toast['level'], message: string) => void;
  dismissToast: (id: number) => void;
  reload: () => void;
  initializeTwin: () => Promise<void>;
  setSimulatorStatus: (status: SimulatorStatus) => void;
}

export const TwinContext = createContext<TwinContextValue | undefined>(undefined);

export function TwinProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<TwinSnapshot | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [loadError, setLoadError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [alertsVersion, setAlertsVersion] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reloadToken, setReloadToken] = useState(0);
  const toastId = useRef(0);

  const dismissToast = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (level: Toast['level'], message: string) => {
      toastId.current += 1;
      const id = toastId.current;
      setToasts((list) => [...list.slice(-3), { id, level, message }]);
      setTimeout(() => dismissToast(id), 5500);
    },
    [dismissToast]
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    getTwinState(controller.signal)
      .then((data) => {
        setSnapshot(data);
        setLoadError(null);
        setLastSyncAt(Date.now());
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(toApiError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadToken]);

  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => setConnection('live');
    const onDisconnect = () => setConnection('offline');
    const onTwinUpdate = (data: TwinSnapshot) => {
      setSnapshot(data);
      setLoadError(null);
      setLastSyncAt(Date.now());
      setConnection('live');
    };
    const onStatus = (status: SimulatorStatus) => {
      setSnapshot((prev) => (prev ? { ...prev, simulator: status } : prev));
    };
    const onNotification = (n: { level: Toast['level']; message: string }) => pushToast(n.level, n.message);
    const onAlertCreated = (a: { severity: string; message: string }) => {
      setAlertsVersion((v) => v + 1);
      pushToast(a.severity === 'CRITICAL' ? 'error' : 'warning', a.message);
    };
    const onAlertChanged = () => setAlertsVersion((v) => v + 1);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.on('twin:update', onTwinUpdate);
    socket.on('simulator:status', onStatus);
    socket.on('notification', onNotification);
    socket.on('alert:created', onAlertCreated);
    socket.on('alert:resolved', onAlertChanged);
    socket.on('alert:updated', onAlertChanged);
    if (socket.connected) setConnection('live');

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('twin:update', onTwinUpdate);
      socket.off('simulator:status', onStatus);
      socket.off('notification', onNotification);
      socket.off('alert:created', onAlertCreated);
      socket.off('alert:resolved', onAlertChanged);
      socket.off('alert:updated', onAlertChanged);
    };
  }, [pushToast]);

  const reload = useCallback(() => setReloadToken((t) => t + 1), []);

  const initializeTwin = useCallback(async () => {
    try {
      await initializeTwinRequest();
      setReloadToken((t) => t + 1);
    } catch (err) {
      setLoadError(toApiError(err));
    }
  }, []);

  const setSimulatorStatus = useCallback((status: SimulatorStatus) => {
    setSnapshot((prev) => (prev ? { ...prev, simulator: status } : prev));
  }, []);

  const value = useMemo<TwinContextValue>(
    () => ({
      snapshot,
      connection,
      loadError,
      loading,
      lastSyncAt,
      alertsVersion,
      toasts,
      pushToast,
      dismissToast,
      reload,
      initializeTwin,
      setSimulatorStatus
    }),
    [snapshot, connection, loadError, loading, lastSyncAt, alertsVersion, toasts, pushToast, dismissToast, reload, initializeTwin, setSimulatorStatus]
  );

  return <TwinContext.Provider value={value}>{children}</TwinContext.Provider>;
}
