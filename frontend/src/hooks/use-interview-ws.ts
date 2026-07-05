"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { getWsUrl } from "@/lib/api";

export interface WSMessage {
  type: string;
  [key: string]: unknown;
}

interface UseInterviewWSOptions {
  interviewId: string | null;
  onMessage?: (msg: WSMessage) => void;
  enabled?: boolean;
}

export function useInterviewWebSocket({
  interviewId,
  onMessage,
  enabled = true,
}: UseInterviewWSOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const shouldReconnectRef = useRef(false);
  const queueRef = useRef<Record<string, unknown>[]>([]);
  const [connected, setConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WSMessage | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const send = useCallback((data: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
      return;
    }

    // Keep the most recent code edit only; queue semantic events like run/question/response.
    if (data.type === "code_edit") {
      queueRef.current = queueRef.current.filter((item) => item.type !== "code_edit");
    }
    queueRef.current = [...queueRef.current, data].slice(-20);
  }, []);

  useEffect(() => {
    if (!interviewId || !enabled) return;
    shouldReconnectRef.current = true;

    const connect = () => {
      const ws = new WebSocket(getWsUrl(interviewId));
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        reconnectAttemptRef.current = 0;
        const queued = queueRef.current;
        queueRef.current = [];
        queued.forEach((item) => ws.send(JSON.stringify(item)));
      };
      ws.onclose = () => {
        setConnected(false);
        if (!shouldReconnectRef.current) return;
        reconnectAttemptRef.current += 1;
        const delay = Math.min(5000, 500 * reconnectAttemptRef.current);
        reconnectTimerRef.current = setTimeout(connect, delay);
      };
      ws.onerror = () => setConnected(false);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as WSMessage;
          setLastMessage(msg);
          onMessageRef.current?.(msg);
        } catch {
          /* ignore parse errors */
        }
      };
    };

    connect();

    return () => {
      shouldReconnectRef.current = false;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [interviewId, enabled]);

  return { connected, lastMessage, send };
}
