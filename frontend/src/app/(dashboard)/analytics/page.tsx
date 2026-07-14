"use client";

import { PageHeader } from "@/components/page-header";
import {
  ApplicationsTrendChart, DepartmentChart, BarDistributionChart,
} from "@/components/dashboard/charts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/lib/queries/monitoring";

export default function AnalyticsPage() {
  const { data, isLoading } = useDashboard();

  return (
    <>
      <PageHeader title="Analytics" description="Advanced insights across the ecosystem." />

      {isLoading || !data ? (
        <div className="space-y-4">
          <Card className="p-5"><Skeleton className="h-64 w-full" /></Card>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-5"><Skeleton className="h-64 w-full" /></Card>
            <Card className="p-5"><Skeleton className="h-64 w-full" /></Card>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-5"><Skeleton className="h-64 w-full" /></Card>
            <Card className="p-5"><Skeleton className="h-64 w-full" /></Card>
          </div>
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
