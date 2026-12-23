'use client';

import { useEffect, useRef, useState } from 'react';
import { API_BASE, getToken } from './api';

export type OrderRealtimeType =
  | 'CONNECTED'
  | 'HEARTBEAT'
  | 'ORDER_CREATED'
  | 'ORDER_UPDATED'
  | 'ORDER_ASSIGNED'
  | 'ORDER_CANCELLED';

export interface OrderRealtimeEvent {
  type: OrderRealtimeType;
  orderId?: string;
  orderCode?: string;
  branchId?: string | null;
  status?: string;
  shipperId?: string | null;
  totalAmount?: number;
  timestamp: string;
}

export function playNewOrderChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(880, now, 0.14);
    playTone(1174.66, now + 0.12, 0.22);
    setTimeout(() => ctx.close().catch(() => undefined), 600);
  } catch {
    // Ignore audio restriction before user gesture
  }
}

interface UseOrderRealtimeOptions {
  /** Relative path under API_BASE, e.g. '/orders/stream' */
  streamPath: string | null;
  enabled: boolean;
  /** Called immediately when an order change event arrives or tab becomes visible / polls */
  onSync: () => void;
  /** Optional handler for incoming real order events (e.g., show toast/chime) */
  onOrderEvent?: (event: OrderRealtimeEvent) => void;
  /** Fallback poll interval while tab is visible (ms). Set 0 to disable. */
  pollIntervalMs?: number;
}

export function useOrderRealtime({
  streamPath,
  enabled,
  onSync,
  onOrderEvent,
  pollIntervalMs = 10000,
}: UseOrderRealtimeOptions) {
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastAlert, setLastAlert] = useState<OrderRealtimeEvent | null>(null);

  const onSyncRef = useRef(onSync);
  const onEventRef = useRef(onOrderEvent);
  onSyncRef.current = onSync;
  onEventRef.current = onOrderEvent;

  useEffect(() => {
    if (!enabled || !streamPath) {
      setLiveConnected(false);
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryCount = 0;

    const connectSse = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;

      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      try {
        const token = getToken();
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch(`${API_BASE}${streamPath}`, {
          headers,
          cache: 'no-store',
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error(`SSE status ${res.status}`);
        }

        retryCount = 0;
        if (!cancelled) setLiveConnected(true);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || '';

          for (const frame of frames) {
            const dataLines = frame
              .split(/\r?\n/)
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trim());
            if (dataLines.length === 0) continue;

            try {
              const payload = JSON.parse(dataLines.join('\n')) as OrderRealtimeEvent;
              if (payload.type === 'CONNECTED' || payload.type === 'HEARTBEAT') {
                continue;
              }
              if (payload.type === 'ORDER_CREATED' || payload.type === 'ORDER_ASSIGNED') {
                setLastAlert(payload);
              }
              onEventRef.current?.(payload);
              onSyncRef.current();
            } catch {
              // Ignore non-JSON comments/keepalives
            }
          }
        }
      } catch {
        // Reconnect below unless unmounted/aborted
      }

      if (!cancelled) {
        setLiveConnected(false);
        if (document.visibilityState === 'visible') {
          const delay = Math.min(2000 * Math.pow(1.6, retryCount), 10000);
          retryCount += 1;
          retryTimer = setTimeout(connectSse, delay);
        }
      }
    };

    connectSse();

    const pollTimer =
      pollIntervalMs > 0
        ? setInterval(() => {
            if (!cancelled && document.visibilityState === 'visible') {
              onSyncRef.current();
            }
          }, pollIntervalMs)
        : null;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        onSyncRef.current();
        if (!activeController || activeController.signal.aborted) {
          connectSse();
        }
      } else {
        activeController?.abort();
        setLiveConnected(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      activeController?.abort();
      if (retryTimer) clearTimeout(retryTimer);
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      setLiveConnected(false);
    };
  }, [enabled, streamPath, pollIntervalMs]);

  return {
    liveConnected,
    lastAlert,
    clearLastAlert: () => setLastAlert(null),
  };
}
