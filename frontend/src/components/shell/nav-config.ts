import {
  LayoutDashboard,
  Users,
  Building2,
  Network,
  LineChart,
  FileBarChart,
  ScrollText,
  Mail,
  ShieldAlert,
  Bell,
  Settings,
  GraduationCap,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "User Management", href: "/users", icon: Users },
  { label: "Departments", href: "/departments", icon: Building2 },
  { label: "Cell Management", href: "/cells", icon: Network },
  { label: "Training Monitor", href: "/trainings", icon: GraduationCap },
  { label: "Analytics", href: "/analytics", icon: LineChart },
  { label: "Reports", href: "/reports", icon: FileBarChart },
  { label: "Audit Logs", href: "/audit-logs", icon: ScrollText },
  { label: "Email Monitoring", href: "/emails", icon: Mail },
  { label: "Security Center", href: "/security", icon: ShieldAlert },
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "System Settings", href: "/settings", icon: Settings },
];
