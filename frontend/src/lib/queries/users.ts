"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateUserInput,
  Paginated,
  SafeUser,
  UpdateUserInput,
  UserQuery,
} from "@admin/shared";
import { api, qs } from "@/lib/api";

const KEY = "users";

export function useUsers(query: Partial<UserQuery>) {
  return useQuery({
    queryKey: [KEY, query],
    queryFn: () => api.get<Paginated<SafeUser>>(`/users${qs(query)}`),
  });
}
export function useUser(id: string | undefined) {
  return useQuery({
    queryKey: [KEY, "detail", id],
    queryFn: () => api.get<SafeUser>(`/users/${id}`),
    enabled: !!id,
  });
}
function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: [KEY] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };
}
export function useCreateUser() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: CreateUserInput) =>
      api.post<{ user: SafeUser; tempPassword?: string }>("/users", input),
    onSuccess: invalidate,
  });
}
export function useUpdateUser(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: UpdateUserInput) => api.patch<SafeUser>(`/users/${id}`, input),
    onSuccess: invalidate,
  });
}
export function useUserStatus() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: "active" | "suspended" }) =>
      api.post<SafeUser>(`/users/${id}/status`, { status }),
    onSuccess: invalidate,
  });
}
export function useResetPassword() {
  return useMutation({
    mutationFn: (id: string) => api.post<{ tempPassword?: string }>(`/users/${id}/reset-password`, {}),
  });
}
export function useDeleteUser() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/users/${id}`),
    onSuccess: invalidate,
  });
}
export function useImpersonate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<SafeUser>(`/users/${id}/impersonate`, {}),
    onSuccess: (user) => {
      qc.clear();
      qc.setQueryData(["me"], user);
    },
  });
}
export function useStopImpersonating() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<SafeUser>("/auth/stop-impersonating", {}),
    onSuccess: (user) => {
      qc.clear();
      qc.setQueryData(["me"], user);
    },
  });
}
export function useForceLogout() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api.post<{ revoked: number }>(`/users/${id}/force-logout`, {}),
    onSuccess: invalidate,
  });
}

export function useBulkImport() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { users: any[] }) =>
      api.post<{ imported: { name: string; email: string; role: string; tempPassword?: string }[]; errors: string[] }>("/users/bulk-import", input),
    onSuccess: invalidate,
  });
}

export function useBulkStatus() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { ids?: string[]; department?: string; status: "active" | "suspended" }) =>
      api.post<{ modifiedCount: number }>("/users/bulk-status", input),
    onSuccess: invalidate,
  });
}
