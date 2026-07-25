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
  const shaped = data.map((d) => ({ ...d, short: d.date.slice(5) }));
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
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <ChartCard title="Department Distribution" bodyClassName="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="h-52 w-full sm:w-1/2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" cx="50%" cy="50%" innerRadius={52} outerRadius={84} paddingAngle={2} stroke="var(--card)" strokeWidth={2}>
              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => {
              const v = Number(value);
              return [`${v} (${total ? Math.round((v / total) * 100) : 0}%)`, name as string];
            }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-1 flex-col justify-center gap-1.5 sm:w-1/2">
        {data.map((d, i) => (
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
  return s === "Round1Completed" ? "Round 1" : s;
}

// Long status names (e.g. "Rejected by Department") overlap on a horizontal
// axis, so render each tick rotated and truncated with a full-text <title>.
function AngledTick(props: { x?: number; y?: number; payload?: { value?: string } }) {
  const { x = 0, y = 0, payload } = props;
  const full = payload?.value ?? "";
  const label = full.length > 20 ? `${full.slice(0, 19)}…` : full;
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        dy={4}
        x={-4}
        textAnchor="end"
        transform="rotate(-32)"
        fontSize={10.5}
        fill="var(--muted-foreground)"
      >
        <title>{full}</title>
        {label}
      </text>
    </g>
  );
}

export function BarDistributionChart({ title, data }: { title: string; data: ChartDatum[] }) {
  const shaped = data.map((d) => ({ ...d, short: shortLabel(d.label) }));
  return (
    <ChartCard title={title}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={shaped} margin={{ left: -16, right: 8, top: 4, bottom: 44 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="short" tick={<AngledTick />} interval={0} height={64} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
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
