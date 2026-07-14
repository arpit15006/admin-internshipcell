import type {
  AnalyticsQuery,
  ChartDatum,
  DashboardResponse,
  TrendPoint,
} from '@admin/shared';
import { repos } from '../repositories';

function bucketKey(iso: string, granularity: 'daily' | 'weekly' | 'monthly'): string {
  const d = new Date(iso);
  if (granularity === 'monthly') return iso.slice(0, 7); // YYYY-MM
  if (granularity === 'weekly') {
    // ISO week start (Monday)
    const day = (d.getUTCDay() + 6) % 7;
    const monday = new Date(d);
    monday.setUTCDate(d.getUTCDate() - day);
    return monday.toISOString().slice(0, 10);
  }
  return iso.slice(0, 10); // YYYY-MM-DD
}

export async function getDashboard(): Promise<DashboardResponse> {
  const [users, departments, ads, apps, emails, security, studentCount] = await Promise.all([
    repos.users.all(),
    repos.departments.all(),
    repos.advertisements.all(),
    repos.applications.all(),
    repos.emails.all(),
    repos.security.all(),
    repos.students.count(),
  ]);

  const liveUsers = users.filter((u) => !u.isDeleted);

  const metrics = {
    // Count the shared `students` collection (the source of truth for students),
    // falling back to student-role users if that collection is empty.
    totalStudents:
      studentCount || liveUsers.filter((u) => u.role === 'student').length,
    totalDepartments: departments.filter((d) => !d.isDeleted).length,
    totalCoordinators: liveUsers.filter((u) => u.role === 'coordinator').length,
    totalOfficers: liveUsers.filter((u) => u.role === 'internship_cell').length,
    advertisementsCreated: ads.length,
    applicationsSubmitted: apps.length,
    shortlistedStudents: apps.filter((a) => a.status === 'Shortlisted').length,
    rejectedStudents: apps.filter((a) => a.status === 'Rejected').length,
    emailsSent: emails.filter((e) => e.deliveryStatus === 'sent').length,
    securityAlerts: security.filter((e) => e.severity === 'high' || e.severity === 'critical').length,
  };

  // Applications trend (daily, last 14 buckets)
  const trendMap = new Map<string, number>();
  for (const a of apps) {
    const k = bucketKey(a.appliedDate, 'daily');
    trendMap.set(k, (trendMap.get(k) ?? 0) + 1);
  }
  const applicationsTrend: TrendPoint[] = [...trendMap.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((x, y) => (x.date < y.date ? -1 : 1))
    .slice(-14);

  // Department distribution
  const deptMap = new Map<string, number>();
  for (const a of apps) deptMap.set(a.department, (deptMap.get(a.department) ?? 0) + 1);
  const departmentDistribution: ChartDatum[] = [...deptMap.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((x, y) => y.value - x.value);

  // Status distribution
  const statusMap = new Map<string, number>();
  for (const a of apps) statusMap.set(a.status, (statusMap.get(a.status) ?? 0) + 1);
  const statusDistribution: ChartDatum[] = [...statusMap.entries()].map(([label, value]) => ({ label, value }));

  // Email analytics
  const emailAnalytics: ChartDatum[] = [
    { label: 'Sent', value: emails.filter((e) => e.deliveryStatus === 'sent').length },
    { label: 'Failed', value: emails.filter((e) => e.deliveryStatus === 'failed').length },
    { label: 'Pending', value: emails.filter((e) => e.deliveryStatus === 'pending').length },
  ];

  // Security analytics
  const securityAnalytics: ChartDatum[] = [
    { label: 'Failed Logins', value: security.filter((e) => e.type === 'LOGIN_FAILED').length },
    { label: 'Blocked Requests', value: security.filter((e) => e.type === 'RATE_LIMIT_HIT').length },
    { label: 'Rate Limit Hits', value: security.filter((e) => e.type === 'RATE_LIMIT_HIT').length },
  ];

  return {
    metrics,
    charts: { applicationsTrend, departmentDistribution, statusDistribution, emailAnalytics, securityAnalytics },
  };
}

export async function getApplicationsTrend(query: AnalyticsQuery): Promise<TrendPoint[]> {
  const apps = await repos.applications.all();
  let filtered = apps;
  if (query.department) filtered = filtered.filter((a) => a.department === query.department);
  if (query.dateFrom) {
    const f = new Date(query.dateFrom).getTime();
    filtered = filtered.filter((a) => new Date(a.appliedDate).getTime() >= f);
  }
  if (query.dateTo) {
    const t = new Date(query.dateTo).getTime();
    filtered = filtered.filter((a) => new Date(a.appliedDate).getTime() <= t);
  }
  const map = new Map<string, number>();
  for (const a of filtered) {
    const k = bucketKey(a.appliedDate, query.granularity);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].map(([date, value]) => ({ date, value })).sort((x, y) => (x.date < y.date ? -1 : 1));
}

export async function getDepartmentAnalytics(): Promise<ChartDatum[]> {
  const apps = await repos.applications.all();
  const map = new Map<string, number>();
  for (const a of apps) map.set(a.department, (map.get(a.department) ?? 0) + 1);
  return [...map.entries()].map(([label, value]) => ({ label, value })).sort((x, y) => y.value - x.value);
}

export async function getEmailAnalytics(): Promise<ChartDatum[]> {
  const emails = await repos.emails.all();
  return [
    { label: 'Sent', value: emails.filter((e) => e.deliveryStatus === 'sent').length },
    { label: 'Failed', value: emails.filter((e) => e.deliveryStatus === 'failed').length },
    { label: 'Pending', value: emails.filter((e) => e.deliveryStatus === 'pending').length },
  ];
}
