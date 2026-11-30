"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Incident, IncidentInput, IncidentUpdate, Paginated, ProblemLog, ProblemQuery, ProblemSummary } from "@admin/shared";
import { api, qs } from "@/lib/api";

// --- Problem Log -------------------------------------------------------------
export function useProblems(query: Partial<ProblemQuery>) {
  return useQuery({
    queryKey: ["problems", query],
    queryFn: () => api.get<Paginated<ProblemLog>>(`/problems${qs(query)}`),
  });
}
export function useProblemSummary() {
  return useQuery({ queryKey: ["problem-summary"], queryFn: () => api.get<ProblemSummary>("/problems/summary") });
}

// --- Incident history ----------------------------------------------------------
export function useIncidents() {
  return useQuery({ queryKey: ["incidents"], queryFn: () => api.get<Incident[]>("/incidents") });
}
export function useSaveIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: IncidentInput | IncidentUpdate }) =>
      id ? api.patch<Incident>(`/incidents/${id}`, input) : api.post<Incident>("/incidents", input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["incidents"] }),
  });
}
export function useDeleteIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<null>(`/incidents/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["incidents"] }),
  });
}
