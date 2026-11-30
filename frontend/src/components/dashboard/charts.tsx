"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartDatum, TrendPoint } from "@admin/shared";
import { Card } from "@/components/ui/card";

// Lead with --primary (the button indigo) so the dominant series matches the
// portal's accent; the rest of the chart palette provides distinct categories.
const COLORS = [
  "var(--primary)", "var(--chart-2)", "var(--chart-3)", "var(--chart-5)", "var(--chart-1)",
  "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6",
];
const tooltipStyle = {
  borderRadius: 8,
  border: "1px solid var(--border)",
  fontSize: 12,
  boxShadow: "0 4px 12px rgb(0 0 0 / 0.08)",
} as const;

function ChartCard({ title, children, bodyClassName }: { title: string; children: React.ReactNode; bodyClassName?: string }) {
  return (
    <Card className="flex flex-col p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">{title}</h2>
      <div className={bodyClassName ?? "h-64"}>{children}</div>
    </Card>
  );
}

export function ApplicationsTrendChart({ data }: { data: TrendPoint[] }) {
  const shaped = (data ?? []).map((d) => ({ ...d, short: d.date.slice(5) }));
  return (
    <ChartCard title="Applications Trend (Daily)">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={shaped} margin={{ left: -16, right: 8, top: 4 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="short" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
          <YAxis tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Area type="monotone" dataKey="value" stroke="var(--primary)" strokeWidth={2} fill="url(#trendFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function DepartmentChart({ data }: { data: ChartDatum[] }) {
  const rows = data ?? [];
  const total = rows.reduce((s, d) => s + d.value, 0);
  return (
    <ChartCard title="Department Distribution" bodyClassName="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="h-52 w-full sm:w-1/2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="label" cx="50%" cy="50%" innerRadius={52} outerRadius={84} paddingAngle={2} stroke="var(--card)" strokeWidth={2}>
              {rows.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => {
              const v = Number(value);
              return [`${v} (${total ? Math.round((v / total) * 100) : 0}%)`, name as string];
            }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {/* Many departments: the legend scrolls inside the card instead of
          stretching it (same as the Internship Cell dashboard). */}
      <ul className="flex max-h-52 flex-1 flex-col gap-1.5 overflow-y-auto pr-2 sm:w-1/2">
        {rows.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="min-w-0 flex-1 truncate text-muted-foreground" title={d.label}>{d.label}</span>
            <span className="shrink-0 font-medium tabular-nums text-foreground">{d.value}</span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}

function shortLabel(s: string) {
  if (s === "Round1Completed") return "Round 1";
  // Cut to 11 characters this read "Selected fo…", which looked like the old
  // "Selected For Training" name.
  if (s === "Selected for Round 2") return "Round 2";
  return s;
}

// Truncate long status names on the x-axis so they don't overlap; the full name
// stays visible in the tooltip. A tickFormatter (plain function) is used instead
// of a custom tick component to stay compatible with Recharts 3 + React 19.
function truncTick(v: unknown): string {
  const s = String(v ?? "");
  return s.length > 12 ? `${s.slice(0, 11)}…` : s;
}

/** Category labels on the left of a horizontal chart: long names are cut, the tooltip has them whole. */
function sideTick(v: unknown): string {
  const s = String(v ?? "");
  return s.length > 22 ? `${s.slice(0, 21)}…` : s;
}

export function BarDistributionChart({ title, data }: { title: string; data: ChartDatum[] }) {
  const shaped = (data ?? []).map((d) => ({ ...d, short: shortLabel(d.label) }));
  // Many categories (Status Distribution has ten): the names under a vertical
  // chart ran into each other, so lay the bars on their side with the names
  // listed down the left. Short charts (Email, Security) keep upright bars.
  if (shaped.length > 5) {
    return (
      <ChartCard title={title}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={shaped} layout="vertical" margin={{ left: 0, right: 12, top: 0, bottom: 0 }} barCategoryGap={3}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis type="number" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey="label" width={196} tickFormatter={sideTick} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} interval={0} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
            <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={tooltipStyle} />
            <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={18}>
              {shaped.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    );
  }
  return (
    <ChartCard title={title}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={shaped} margin={{ left: -16, right: 8, top: 4, bottom: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="short" tickFormatter={truncTick} tick={{ fontSize: 10.5, fill: "var(--muted-foreground)" }} interval={0} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
          <YAxis tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={tooltipStyle} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={56}>
            {shaped.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
