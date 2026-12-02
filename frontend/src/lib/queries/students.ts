"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Paginated, Student, UpdateStudentOriginInput } from "@admin/shared";
import { api, getAllPages, qs } from "@/lib/api";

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

/** With `all`, every matching student in one list (no pages). */
export function useStudents(query: Partial<StudentRosterQuery>, all = false) {
  return useQuery({
    queryKey: [KEY, query, all],
    queryFn: () =>
      all ? getAllPages<Student>("/students", query) : api.get<Paginated<Student>>(`/students${qs(query)}`),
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

/**
 * Correct or release a claimed enrollment number. Passing null releases it,
 * which is the only way to free a number claimed by the wrong account —
 * signup asserts it and nothing else in the system can take it back.
 */
export function useUpdateStudentEnrollment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; enrollmentNumber: string | null; reason: string }) =>
      api.patch<Student>(`/students/${id}/enrollment`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ["audit"] });
    },
  });
}

/** A student's full record, every advertisement they applied to, and their
 *  training record if a coordinator has started one. */
export interface StudentApplicationRow {
  /** Stable row identity — some live rows carry no application id. */
  key: string;
  id: string;
  advertisementTitle: string;
  department: string;
  status: string;
  appliedDate: string;
  /** When the application reached its current status. */
  statusDate?: string;
  assignedDepartment: string;
}

export interface StudentDetail {
  student: Student & Record<string, unknown>;
  applications: StudentApplicationRow[];
  training: Record<string, unknown> | null;
}

export function useStudentDetail(id: string | undefined) {
  return useQuery({
    queryKey: [KEY, "detail", id],
    queryFn: () => api.get<StudentDetail>(`/students/${id}`),
    enabled: !!id,
  });
}
