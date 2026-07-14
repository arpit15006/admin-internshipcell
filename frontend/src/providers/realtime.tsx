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

    socket.on("data:changed", (payload: { resource?: string }) => {
      const keys = RESOURCE_KEYS[payload?.resource ?? ""] ?? [];
      for (const key of keys) {
        qc.invalidateQueries({ queryKey: [key] });
      }
    });

    return () => {
      socket.off("data:changed");
      socket.disconnect();
    };
  }, [qc]);

  return <>{children}</>;
}
