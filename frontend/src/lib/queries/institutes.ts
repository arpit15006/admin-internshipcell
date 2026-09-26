"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateInstituteInput,
  CreateInstituteDepartmentInput,
  UpdateInstituteInput,
  UpdateInstituteDepartmentInput,
} from "@admin/shared";
import { api } from "@/lib/api";

const KEY = "institutes-manage";

/**
 * An institute with its academic departments and how many students each one
 * currently holds. The counts are what the UI uses to explain why a rename or
 * a delete is refused — institute codes and department names are stored as
 * plain text on every student record, so changing one would orphan them.
 */
export interface InstituteView {
  id: string;
  code: string;
  studentCount: number;
  departments: Array<{ name: string; studentCount: number }>;
}

export function useInstituteManagement() {
  return useQuery({
    queryKey: [KEY],
    queryFn: () => api.get<InstituteView[]>("/institutes/manage"),
  });
}

/**
 * Every mutation answers with the refreshed list, so the cache is swapped in
 * place rather than invalidated and re-fetched.
 */
function useApplyResult() {
  const qc = useQueryClient();
  return (next: InstituteView[]) => {
    qc.setQueryData([KEY], next);
    // The signup picker is a different projection of the same data.
    qc.invalidateQueries({ queryKey: ["institutes"] });
    qc.invalidateQueries({ queryKey: ["audit"] });
  };
}

export function useCreateInstitute() {
  const apply = useApplyResult();
  return useMutation({
    mutationFn: (input: CreateInstituteInput) => api.post<InstituteView[]>("/institutes", input),
    onSuccess: apply,
  });
}

export function useUpdateInstitute() {
  const apply = useApplyResult();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateInstituteInput & { id: string }) =>
      api.patch<InstituteView[]>(`/institutes/${id}`, input),
    onSuccess: apply,
  });
}

export function useDeleteInstitute() {
  const apply = useApplyResult();
  return useMutation({
    mutationFn: (id: string) => api.delete<InstituteView[]>(`/institutes/${id}`),
    onSuccess: apply,
  });
}

export function useAddInstituteDepartment() {
  const apply = useApplyResult();
  return useMutation({
    mutationFn: ({ id, ...input }: CreateInstituteDepartmentInput & { id: string }) =>
      api.post<InstituteView[]>(`/institutes/${id}/departments`, input),
    onSuccess: apply,
  });
}

export function useUpdateInstituteDepartment() {
  const apply = useApplyResult();
  return useMutation({
    // The department is addressed by its CURRENT name in the path and the new
    // one travels in the body. They used to share one `name` key, so a rename
    // put the new name in the path and the server answered "not found".
    // Encoded rather than interpolated raw — names contain "&", spaces and dots.
    mutationFn: ({ id, name, newName }: { id: string; name: string; newName: string }) =>
      api.patch<InstituteView[]>(
        `/institutes/${id}/departments/${encodeURIComponent(name)}`,
        { name: newName } satisfies UpdateInstituteDepartmentInput,
      ),
    onSuccess: apply,
  });
}

export function useDeleteInstituteDepartment() {
  const apply = useApplyResult();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      api.delete<InstituteView[]>(`/institutes/${id}/departments/${encodeURIComponent(name)}`),
    onSuccess: apply,
  });
}
