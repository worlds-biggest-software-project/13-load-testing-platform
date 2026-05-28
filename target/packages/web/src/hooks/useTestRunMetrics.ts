'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

export type LiveMetrics = {
  timestamp: number;
  avgMs: number;
  p95Ms: number;
  p99Ms: number;
  rps: number;
  errorRate: number;
  activeVus: number;
  iterationCount: number;
};

type ConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error';

export function useTestRunMetrics(runId: string | null) {
  const [metrics, setMetrics] = useState<LiveMetrics[]>([]);
  const [state, setState] = useState<ConnectionState>('disconnected');
  const wsRef = useRef<WebSocket | null>(null);

  const connect = useCallback(() => {
    if (!runId) return;

    setState('connecting');
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:4000';
    const ws = new WebSocket(`${wsUrl}/api/v1/runs/${runId}/live`);
    wsRef.current = ws;

    ws.onopen = () => setState('connected');

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as LiveMetrics;
        setMetrics((prev) => [...prev, data]);
      } catch {
        // ignore malformed messages
      }
    };

    ws.onerror = () => setState('error');

    ws.onclose = () => {
      setState('disconnected');
      wsRef.current = null;
    };
  }, [runId]);

  const disconnect = useCallback(() => {
    wsRef.current?.close();
    wsRef.current = null;
    setState('disconnected');
  }, []);

  const reset = useCallback(() => {
    setMetrics([]);
  }, []);

  useEffect(() => {
    connect();
    return disconnect;
  }, [connect, disconnect]);

  return { metrics, state, connect, disconnect, reset };
}
