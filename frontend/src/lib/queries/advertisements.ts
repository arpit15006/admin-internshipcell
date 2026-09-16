"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

const KEY = "advertisements";

/**
 * Advertisements are owned by the TEC portal. Admin reads them and may retire
 * one (close or archive) as an oversight control — there is deliberately no
 * create/edit/publish here, because publishing fans out a mass email and a
 * second implementation of those rules would drift from TEC's.
 */
export interface AdvertisementRow {
  id: string;
  title: string;
  department: string;
  placementDepartments: string[];
  vacancy: number;
  stipend: string;
  duration: string;
  minCGPA: number | null;
  status: string;
  createdByName: string;
  applicationsCount: number;
  applicationDeadline: string;
  interviewDate: string;
  createdAt: string;
  isDeleted: boolean;
}

export interface AdvertisementApplicantRow {
  id: string;
  studentName: string;
  enrollmentNumber: string;
  email: string;
  status: string;
  appliedDate: string;
}

export interface AdvertisementDetail extends AdvertisementRow {
  description: string;
  responsibilities: string;
  eligibilityCriteria: string;
  requiredSkills: string[];
  interviewTime: string;
  venue: string;
  sendEmail: boolean;
  /** 'none' means no mail went out — TEC skips an ad that carries no targeting. */
  audience: "all" | "institutes" | "none";
  targetedInstitutes: string[];
  applicants: AdvertisementApplicantRow[];
}

export function useAdvertisements() {
  return useQuery({
    queryKey: [KEY],
    queryFn: () => api.get<AdvertisementRow[]>("/advertisements"),
  });
}

export function useAdvertisement(id: string | undefined) {
  return useQuery({
    queryKey: [KEY, "detail", id],
    queryFn: () => api.get<AdvertisementDetail>(`/advertisements/${id}`),
    enabled: !!id,
  });
}

export function useRetireAdvertisement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "close" | "archive" }) =>
      api.post<AdvertisementRow>(`/advertisements/${id}/${action}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["audit"] });
    },
  });
}
