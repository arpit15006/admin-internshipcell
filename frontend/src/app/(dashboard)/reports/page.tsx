"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, FileText, FileType, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { REPORT_TYPES, type ReportType, type ExportFormat } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { PaginationBar } from "@/components/pagination-bar";
import { RecordCount } from "@/components/record-count";
import { useClientPagination } from "@/lib/use-client-pagination";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, apiUrl } from "@/lib/api";

interface ReportPreview {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}

const REPORT_LABELS: Record<ReportType, string> = {
  users: "User Report",
  departments: "Department Report",
  internships: "Internship Report",
  selections: "Selection Report",
  training: "Training Report",
  placements: "Placements Report",
  emails: "Email Report",
  security: "Security Report",
  audit: "Audit Report",
};
const REPORT_ITEMS: Record<string, string> = Object.fromEntries(REPORT_TYPES.map((t) => [t, REPORT_LABELS[t]]));
const FORMAT_EXT: Record<ExportFormat, string> = { excel: "xlsx", csv: "csv", pdf: "pdf" };
/** Preview page size for the log reports. The export always carries the whole report. */
const PAGE_SIZE = 25;
/** Log reports can run to thousands of rows, so only these keep pages; the rest show every row. */
const PAGED_REPORTS = new Set<ReportType>(["emails", "security", "audit"]);

export default function ReportsPage() {
  const [type, setType] = useState<ReportType>("users");
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["report", type],
    queryFn: () => api.get<ReportPreview>(`/reports/${type}`),
  });

  const handleExport = async (format: ExportFormat) => {
    setExporting(format);
    try {
      const res = await fetch(apiUrl(`/reports/${type}/export?format=${format}`), { credentials: "include" });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${type}-report.${FORMAT_EXT[format]}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Export started");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(null);
    }
  };

  // The preview used to stop at the first 200 rows and tell you to export the
  // file to see the rest. It pages through all of them instead.
  const rows = useMemo<(string | number)[][]>(() => data?.rows ?? [], [data]);
  const pageSize = PAGED_REPORTS.has(type) ? PAGE_SIZE : Math.max(rows.length, 1);
  const { pageItems, page, totalPages, total, setPage, showBar } = useClientPagination(rows, pageSize);

  return (
    <>
      <PageHeader
        title="Reports"
        description="Generate and export reports across the portal."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" className="cursor-pointer" disabled={exporting !== null} onClick={() => handleExport("excel")}>
              {exporting === "excel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} Excel
            </Button>
            <Button variant="outline" className="cursor-pointer" disabled={exporting !== null} onClick={() => handleExport("csv")}>
              {exporting === "csv" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileType className="h-4 w-4" />} CSV
            </Button>
            <Button variant="outline" className="cursor-pointer" disabled={exporting !== null} onClick={() => handleExport("pdf")}>
              {exporting === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} PDF
            </Button>
          </div>
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-2 sm:max-w-xs">
          <Label>Report Type</Label>
          <Select items={REPORT_ITEMS} value={type} onValueChange={(v) => v && setType(v as ReportType)}>
            <SelectTrigger className="w-full" aria-label="Select report type"><SelectValue /></SelectTrigger>
            <SelectContent>
              {REPORT_TYPES.map((t) => <SelectItem key={t} value={t}>{REPORT_LABELS[t]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">{data?.title ?? REPORT_LABELS[type]}</h2>
        </div>
        <div className="max-h-[calc(100vh-24rem)] overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}
            </div>
          ) : !data || data.columns.length === 0 ? (
            <EmptyState icon={FileText} title="No data" description="This report has no rows to preview." />
          ) : (
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow>
                  {data.columns.map((col) => <TableHead key={col}>{col}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageItems.map((row, ri) => (
                  <TableRow key={(page - 1) * pageSize + ri}>
                    {row.map((cell, ci) => (
                      <TableCell key={ci} className={ci === 0 ? "font-medium text-foreground" : "text-muted-foreground"}>{cell}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </Card>

      {showBar ? (
        <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      ) : total > 0 ? (
        <RecordCount total={total} />
      ) : null}
    </>
  );
}
