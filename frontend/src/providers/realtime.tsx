"use client";

import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE } from "@/lib/api";

/**
 * Real-time sync for the Super Admin Portal. Connects to the backend Socket.IO
 * server and invalidates the affected TanStack Query keys on every
 * `data:changed` event (emitted by the backend change stream when ANY portal
 * writes) — so admin dashboards/lists update instantly without manual refresh.
 */
const RESOURCE_KEYS: Record<string, string[]> = {
  users: ["users", "dashboard"],
  departments: ["departments", "dashboard"],
  cells: ["cells", "dashboard"],
  students: ["students", "dashboard"],
  internships: ["internships", "dashboard"],
  applications: ["dashboard", "reports"],
  advertisements: ["dashboard", "reports"],
  emails: ["emails", "dashboard"],
  security: ["security", "dashboard"],
  notifications: ["notifications"],
  audit: ["audit-logs"],
  problems: ["problems", "problem-summary"],
  incidents: ["incidents"],
  dashboard: ["dashboard"],
};

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();

  useEffect(() => {
    const socket: Socket = io(API_BASE || undefined, {
      path: "/socket.io",
      withCredentials: true,
      transports: ["websocket", "polling"],
    });

    // The server now admits signed-in users only, and drops a socket when its
    // access token expires. Socket.IO does not retry after either of those
    // (a refused handshake or a server-side disconnect), so try again a little
    // later: by then an API call has usually renewed the cookie. Refetch on
    // reconnect so nothing that changed in between is missed.
    let retry: ReturnType<typeof setTimeout> | undefined;
    const reconnectLater = () => {
      clearTimeout(retry);
      retry = setTimeout(() => socket.connect(), 15_000);
    };
    socket.on("connect_error", () => {
      if (!socket.active) reconnectLater();
    });
    socket.on("disconnect", (reason) => {
      if (reason === "io server disconnect") reconnectLater();
    });
    let connectedBefore = false;
    socket.on("connect", () => {
      if (connectedBefore) qc.invalidateQueries();
      connectedBefore = true;
    });

    socket.on("data:changed", (payload: { resource?: string }) => {
      const keys = RESOURCE_KEYS[payload?.resource ?? ""] ?? [];
      for (const key of keys) {
        qc.invalidateQueries({ queryKey: [key] });
      }
    });

    return () => {
      clearTimeout(retry);
      socket.off();
      socket.disconnect();
    };
  }, [qc]);

  return <>{children}</>;
}
