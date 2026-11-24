"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Cell,
  CellQuery,
  CreateCellInput,
  CreateDepartmentInput,
  Department_,
  DepartmentQuery,
  Paginated,
  UpdateCellInput,
  UpdateDepartmentInput,
} from "@admin/shared";
import { api, getAllPages, qs } from "@/lib/api";

// --- Departments -------------------------------------------------------------
/** With `all`, every matching department in one list (no pages). */
export function useDepartments(query: Partial<DepartmentQuery>, all = false) {
  return useQuery({
    queryKey: ["departments", query, all],
    queryFn: () =>
      all
        ? getAllPages<Department_>("/departments", query)
        : api.get<Paginated<Department_>>(`/departments${qs(query)}`),
  });
}
export function useDepartment(id: string | undefined) {
  return useQuery({
    queryKey: ["departments", "detail", id],
    queryFn: () => api.get<Department_>(`/departments/${id}`),
    enabled: !!id,
  });
}
function useInvalidateDept() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["departments"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };
}
export function useCreateDepartment() {
  const invalidate = useInvalidateDept();
  return useMutation({
    mutationFn: (input: CreateDepartmentInput) => api.post<Department_>("/departments", input),
    onSuccess: invalidate,
  });
}
export function useUpdateDepartment(id: string) {
  const invalidate = useInvalidateDept();
  return useMutation({
    mutationFn: (input: UpdateDepartmentInput) => api.patch<Department_>(`/departments/${id}`, input),
    onSuccess: invalidate,
  });
}
export function useDepartmentAction() {
  const invalidate = useInvalidateDept();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "archive" | "delete" }) =>
      action === "delete" ? api.delete(`/departments/${id}`) : api.post(`/departments/${id}/archive`),
    onSuccess: invalidate,
  });
}

// --- Cells -------------------------------------------------------------------
export function useCells(query: Partial<CellQuery>) {
  return useQuery({
    queryKey: ["cells", query],
    queryFn: () => api.get<Paginated<Cell>>(`/cells${qs(query)}`),
  });
}
export function useCell(id: string | undefined) {
  return useQuery({
    queryKey: ["cells", "detail", id],
    queryFn: () => api.get<Cell>(`/cells/${id}`),
    enabled: !!id,
  });
}
function useInvalidateCell() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["cells"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };
}
export function useCreateCell() {
  const invalidate = useInvalidateCell();
  return useMutation({
    mutationFn: (input: CreateCellInput) => api.post<Cell>("/cells", input),
    onSuccess: invalidate,
  });
}
export function useUpdateCell(id: string) {
  const invalidate = useInvalidateCell();
  return useMutation({
    mutationFn: (input: UpdateCellInput) => api.patch<Cell>(`/cells/${id}`, input),
    onSuccess: invalidate,
  });
}
export function useCellAction() {
  const invalidate = useInvalidateCell();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "archive" | "delete" }) =>
      action === "delete" ? api.delete(`/cells/${id}`) : api.post(`/cells/${id}/archive`),
    onSuccess: invalidate,
  });
}
