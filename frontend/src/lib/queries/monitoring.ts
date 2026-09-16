"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AuditLog,
  AuditQuery,
  DashboardResponse,
  EmailLog,
  EmailQuery,
  Notification,
  Paginated,
  SecurityDashboard,
  SecurityEvent,
  SecurityQuery,
  Session,
  Settings,
  UpdateSettingsInput,
} from "@admin/shared";
import { api, qs } from "@/lib/api";

// --- Dashboard ---------------------------------------------------------------
export function useDashboard() {
  return useQuery({ queryKey: ["dashboard"], queryFn: () => api.get<DashboardResponse>("/dashboard") });
}

// --- Audit -------------------------------------------------------------------
export function useAuditLogs(query: Partial<AuditQuery>) {
  return useQuery({
    queryKey: ["audit", query],
    queryFn: () => api.get<Paginated<AuditLog>>(`/audit-logs${qs(query)}`),
  });
}

// --- Emails ------------------------------------------------------------------
export function useEmails(query: Partial<EmailQuery>) {
  return useQuery({
    queryKey: ["emails", query],
    queryFn: () => api.get<Paginated<EmailLog>>(`/emails${qs(query)}`),
  });
}
export function useResendEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<EmailLog>(`/emails/resend/${id}`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["emails"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

// --- Security ----------------------------------------------------------------
export function useSecurityDashboard() {
  return useQuery({ queryKey: ["security", "dashboard"], queryFn: () => api.get<SecurityDashboard>("/security/dashboard") });
}
export function useSecurityEvents(query: Partial<SecurityQuery>) {
  return useQuery({
    queryKey: ["security", "events", query],
    queryFn: () => api.get<Paginated<SecurityEvent>>(`/security/events${qs(query)}`),
  });
}
export function useSessions() {
  return useQuery({ queryKey: ["security", "sessions"], queryFn: () => api.get<Session[]>("/security/sessions") });
}
export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Session>(`/security/sessions/${id}/revoke`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["security"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

// --- Settings ----------------------------------------------------------------
export function useSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: () => api.get<Settings>("/settings") });
}
export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSettingsInput) => api.patch<Settings>("/settings", input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] }),
  });
}

// --- Notifications -----------------------------------------------------------
type NotificationList = Paginated<Notification> & { unreadCount: number };
export function useNotifications(unreadOnly = false, page = 1, limit = 15) {
  return useQuery({
    queryKey: ["notifications", { unreadOnly, page, limit }],
    queryFn: () =>
      api.get<NotificationList>(
        `/notifications?page=${page}&limit=${limit}${unreadOnly ? "&unreadOnly=true" : ""}`,
      ),
    refetchInterval: 30_000,
    // Keeps the current page on screen while the next one loads.
    placeholderData: (prev) => prev,
  });
}
export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
}
export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.patch("/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

// --- Trainings overview (read-only, all departments) -------------------------
export interface TrainingOverviewRow {
  id: string;
  studentName: string;
  enrollmentNumber: string;
  /** Student's academic department (profile / application form). */
  department: string;
  /** Administrative department (of the 78) the training runs in. */
  trainingDepartment: string;
  mentorName: string;
  trainingModule: string;
  status: string;
  applicationStatus: string;
  attendance: number | null;
  startDate: string;
  endDate: string | null;
  completedAt: string | null;
}
export interface TrainingsOverview {
  items: TrainingOverviewRow[];
  total: number;
  active: number;
  completed: number;
  byDepartment: { department: string; total: number; active: number; completed: number }[];
}
export function useTrainingsOverview() {
  return useQuery({
    queryKey: ["trainings-overview"],
    queryFn: () => api.get<TrainingsOverview>("/trainings"),
    refetchInterval: 30_000,
  });
}
