export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
}
export interface ApiError {
  success: false;
  message: string;
  errors?: Record<string, string[]>;
}
export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ChartDatum {
  label: string;
  value: number;
}
export interface TrendPoint {
  date: string;
  value: number;
}

// Dashboard — full placement pipeline metrics
export interface DashboardMetrics {
  // People
  totalStudents: number;
  totalDepartments: number;
  totalCells: number;
  totalCoordinators: number;
  totalOfficers: number;

  // Internship pipeline
  advertisementsCreated: number;
  applicationsSubmitted: number;

  // Canonical workflow stage counters
  interviewScheduled: number;
  selectedForTraining: number;
  trainingInProgress: number;
  trainingCompleted: number;
  readyToJoin: number;
  joined: number;
  rejectedStudents: number;

  // Communication & security
  emailsSent: number;
  securityAlerts: number;
  activeSessions: number;
}

export interface DashboardCharts {
  applicationsTrend: TrendPoint[];
  departmentDistribution: ChartDatum[];
  statusDistribution: ChartDatum[];
  emailAnalytics: ChartDatum[];
  securityAnalytics: ChartDatum[];
}

export interface DashboardResponse {
  metrics: DashboardMetrics;
  charts: DashboardCharts;
}

// Security dashboard
export interface SecurityDashboard {
  failedLogins: number;
  rateLimitedRequests: number;
  suspiciousActivity: number;
  lockedAccounts: number;
  activeSessions: number;
  bySeverity: ChartDatum[];
  byType: ChartDatum[];
}
