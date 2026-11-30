import type {
  AnalyticsQuery,
  ChartDatum,
  DashboardResponse,
  TrendPoint,
} from '@admin/shared';
import { APPLICATION_WORKFLOW_STATE, applicationStatusLabel } from '@admin/shared';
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
  // Email and security logs only feed totals here: count them in the database
  // instead of loading every row (both logs only ever grow).
  const [users, departments, cells, ads, apps, emailByStatus, securityBySeverity, securityByType, studentCount, activeSessions] = await Promise.all([
    repos.users.all(),
    repos.departments.all(),
    repos.cells.all(),
    repos.advertisements.all(),
    repos.applications.all(),
    repos.emails.countBy('deliveryStatus'),
    repos.security.countBy('severity'),
    repos.security.countBy('type'),
    repos.students.count(),
    repos.sessions.active(),
  ]);
  const tally = (rows: { key: string; count: number }[], ...keys: string[]) =>
    rows.filter((r) => keys.includes(r.key)).reduce((n, r) => n + r.count, 0);

  const liveUsers = users.filter((u) => !u.isDeleted);

  const metrics = {
    // Count the shared `students` collection, fallback to student-role users.
    totalStudents:
      studentCount || liveUsers.filter((u) => u.role === 'student').length,
    totalDepartments: departments.filter((d) => !d.isDeleted).length,
    totalCells: cells.filter((c) => !c.isDeleted).length,
    totalCoordinators: liveUsers.filter((u) => u.role === 'coordinator').length,
    totalOfficers: liveUsers.filter((u) => u.role === 'internship_cell').length,
    advertisementsCreated: ads.length,
    applicationsSubmitted: apps.length,

    // Canonical pipeline stages
    interviewScheduled: apps.filter((a) => a.status === APPLICATION_WORKFLOW_STATE.INTERVIEW_SCHEDULED).length,
    selectedForTraining: apps.filter((a) => a.status === APPLICATION_WORKFLOW_STATE.SELECTED_FOR_TRAINING).length,
    trainingInProgress: apps.filter((a) => a.status === APPLICATION_WORKFLOW_STATE.TRAINING_IN_PROGRESS).length,
    trainingCompleted: apps.filter((a) => a.status === APPLICATION_WORKFLOW_STATE.TRAINING_COMPLETED).length,
    readyToJoin: apps.filter((a) => a.status === APPLICATION_WORKFLOW_STATE.READY_TO_JOIN).length,
    joined: apps.filter((a) => a.status === APPLICATION_WORKFLOW_STATE.JOINED).length,
    rejectedStudents: apps.filter((a) => a.status === APPLICATION_WORKFLOW_STATE.REJECTED).length,

    emailsSent: tally(emailByStatus, 'sent'),
    securityAlerts: tally(securityBySeverity, 'high', 'critical'),
    activeSessions: activeSessions.length,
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
  const statusDistribution: ChartDatum[] = [...statusMap.entries()].map(([status, value]) => ({ label: applicationStatusLabel(status), value }));

  // Email analytics
  const emailAnalytics: ChartDatum[] = [
    { label: 'Sent', value: tally(emailByStatus, 'sent') },
    { label: 'Failed', value: tally(emailByStatus, 'failed') },
    { label: 'Pending', value: tally(emailByStatus, 'pending') },
  ];

  // Security analytics
  const securityAnalytics: ChartDatum[] = [
    { label: 'Failed Logins', value: tally(securityByType, 'LOGIN_FAILED') },
    { label: 'Blocked Requests', value: tally(securityByType, 'RATE_LIMIT_HIT') },
    { label: 'Rate Limit Hits', value: tally(securityByType, 'RATE_LIMIT_HIT') },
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
  const byStatus = await repos.emails.countBy('deliveryStatus');
  const n = (s: string) => byStatus.find((r) => r.key === s)?.count ?? 0;
  return [
    { label: 'Sent', value: n('sent') },
    { label: 'Failed', value: n('failed') },
    { label: 'Pending', value: n('pending') },
  ];
}
