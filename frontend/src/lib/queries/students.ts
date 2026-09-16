"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Paginated, Student, UpdateStudentOriginInput } from "@admin/shared";
import { api, qs } from "@/lib/api";

const KEY = "students";

/** One entry of the Admin-owned institute → academic department master data. */
export interface InstituteOption {
  code: string;
  departments: string[];
}

export interface StudentRosterQuery {
  page: number;
  limit: number;
  search?: string;
}

export function useStudents(query: Partial<StudentRosterQuery>) {
  return useQuery({
    queryKey: [KEY, query],
    queryFn: () => api.get<Paginated<Student>>(`/students${qs(query)}`),
  });
}

/**
 * Master data changes only when the college sheet is re-seeded, so it is cached
 * for the session rather than refetched behind every dialog open.
 */
export function useInstitutes() {
  return useQuery({
    queryKey: ["institutes"],
    queryFn: () => api.get<InstituteOption[]>("/institutes"),
    staleTime: Infinity,
  });
}

/**
 * Admin-only correction of a student's institute + academic department — the
 * fields the student is locked out of after signup.
 */
export function useUpdateStudentOrigin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateStudentOriginInput & { id: string }) =>
      api.patch<Student>(`/students/${id}`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      // The change is audited, so the log view is stale too.
      qc.invalidateQueries({ queryKey: ["audit"] });
    },
  });
}
