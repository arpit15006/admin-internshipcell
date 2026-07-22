"use client";

import {
  Users, Building2, UserCog, Briefcase, Megaphone, FileText,
  Star, XCircle, Mail, ShieldAlert,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { MetricCard } from "@/components/dashboard/metric-card";
import {
  ApplicationsTrendChart, DepartmentChart, BarDistributionChart,
} from "@/components/dashboard/charts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/lib/queries/monitoring";

export default function DashboardPage() {
  const { data, isLoading } = useDashboard();
  const m = data?.metrics;

  return (
    <>
      <PageHeader title="Dashboard" description="System-wide overview of users, internships, emails, and security." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <MetricCard label="Total Students" value={m?.totalStudents ?? 0} icon={Users} tone="indigo" loading={isLoading} />
        <MetricCard label="Departments" value={m?.totalDepartments ?? 0} icon={Building2} tone="sky" loading={isLoading} />
        <MetricCard label="Department Coordinators" value={m?.totalCoordinators ?? 0} icon={UserCog} tone="default" loading={isLoading} />
        <MetricCard label="Internship Officers" value={m?.totalOfficers ?? 0} icon={Briefcase} tone="default" loading={isLoading} />
        <MetricCard label="Advertisements" value={m?.advertisementsCreated ?? 0} icon={Megaphone} tone="indigo" loading={isLoading} />
        <MetricCard label="Applications" value={m?.applicationsSubmitted ?? 0} icon={FileText} tone="sky" loading={isLoading} />
        <MetricCard label="Interview Scheduled" value={m?.interviewScheduled ?? 0} icon={Star} tone="indigo" loading={isLoading} />
        <MetricCard label="Rejected" value={m?.rejectedStudents ?? 0} icon={XCircle} tone="red" loading={isLoading} />
        <MetricCard label="Emails Sent" value={m?.emailsSent ?? 0} icon={Mail} tone="emerald" loading={isLoading} />
        <MetricCard label="Security Alerts" value={m?.securityAlerts ?? 0} icon={ShieldAlert} tone="amber" loading={isLoading} />
      </div>

      {isLoading || !data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5"><Skeleton className="h-64 w-full" /></Card>
          <Card className="p-5"><Skeleton className="h-64 w-full" /></Card>
        </div>
      ) : (
        <div className="space-y-4">
          <ApplicationsTrendChart data={data.charts.applicationsTrend} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DepartmentChart data={data.charts.departmentDistribution} />
            <BarDistributionChart title="Status Distribution" data={data.charts.statusDistribution} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <BarDistributionChart title="Email Analytics" data={data.charts.emailAnalytics} />
            <BarDistributionChart title="Security Analytics" data={data.charts.securityAnalytics} />
          </div>
        </div>
      )}
    </>
  );
}
