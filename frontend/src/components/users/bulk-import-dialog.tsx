"use client";

import { useState } from "react";
import { Loader2, Upload, AlertCircle, CheckCircle2, Download, FileDown } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useBulkImport } from "@/lib/queries/users";
import { useDepartments } from "@/lib/queries/org";

interface ParsedUser {
  name: string;
  email: string;
  phone: string;
  role: string;
  department: string | null;
  error?: string;
}

interface ImportedCred {
  name: string;
  email: string;
  phone?: string;
  role: string;
  department?: string | null;
  tempPassword?: string;
}

const ALLOWED_ROLES = ["admin", "internship_cell", "coordinator"];

/** Split one CSV line into cells, honouring double-quoted values with commas. */
function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; } // escaped quote
      else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cells.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

function downloadCsv(fileName: string, rows: string[][]) {
  const content = rows
    .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob(["﻿" + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function BulkImportDialog({
  open, onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const bulkImport = useBulkImport();
  const { data: deptData } = useDepartments({ limit: 100 });
  const departments = deptData?.items ?? [];
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedUser[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [importedCreds, setImportedCreds] = useState<ImportedCred[] | null>(null);

  const resetState = () => {
    setFile(null);
    setParsed([]);
    setErrors([]);
    setServerErrors([]);
    setImportedCreds(null);
  };

  /** Downloadable input template with the exact headers + sample rows. */
  const downloadTemplate = () => {
    const freeDept = departments.find((d) => !d.coordinatorId)?.name ?? "ADMISSION CELL";
    downloadCsv("bulk_import_template.csv", [
      ["name", "email", "phone", "role", "department"],
      ["Ravi Sharma", "ravi.sharma@paruluniversity.ac.in", "9876543210", "internship_cell", ""],
      ["Priya Patel", "priya.patel@paruluniversity.ac.in", "9876543211", "coordinator", freeDept],
      ["Amit Kumar", "amit.kumar@paruluniversity.ac.in", "9876543212", "admin", ""],
    ]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setImportedCreds(null);
    setServerErrors([]);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        setParsed([]);
        setErrors(["CSV must have a header row and at least one data row."]);
        return;
      }

      const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
      const idx = {
        name: headers.indexOf("name"),
        email: headers.indexOf("email"),
        phone: headers.indexOf("phone"),
        role: headers.indexOf("role"),
        department: headers.indexOf("department"),
      };
      if (idx.name === -1 || idx.email === -1 || idx.phone === -1 || idx.role === -1) {
        setParsed([]);
        setErrors(["CSV headers must include 'name', 'email', 'phone' and 'role' (optional: 'department'). Download the template below."]);
        return;
      }

      const deptByLower = new Map(departments.map((d) => [d.name.toLowerCase(), d]));
      const rows: ParsedUser[] = [];
      const rowErrors: string[] = [];
      const seenEmails = new Set<string>();
      const seenPhones = new Set<string>();
      const claimedDepts = new Set<string>();

      for (let i = 1; i < lines.length; i++) {
        const cells = splitCsvLine(lines[i]);
        const name = cells[idx.name] ?? "";
        const email = (cells[idx.email] ?? "").toLowerCase();
        const phone = cells[idx.phone] ?? "";
        const role = (cells[idx.role] ?? "").toLowerCase();
        const department = idx.department !== -1 ? cells[idx.department] || null : null;

        let error: string | undefined;
        if (name.length < 2) error = "Missing/short name";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) error = "Invalid email";
        else if (seenEmails.has(email)) error = "Duplicate email in file";
        else if (!/^[6-9]\d{9}$/.test(phone)) error = "Phone must be a 10-digit mobile number";
        else if (seenPhones.has(phone)) error = "Duplicate phone in file";
        else if (!ALLOWED_ROLES.includes(role)) error = "Role must be admin, internship_cell, or coordinator";
        else if (role === "coordinator") {
          if (!department) error = "Coordinators need a department";
          else {
            const dept = deptByLower.get(department.toLowerCase());
            if (!dept) error = `Unknown department "${department}"`;
            else if (dept.coordinatorId) error = `${dept.name} already has a coordinator`;
            else if (claimedDepts.has(dept.id)) error = `${dept.name} repeated in file`;
            else claimedDepts.add(dept.id);
          }
        }

        seenEmails.add(email);
        seenPhones.add(phone);
        if (error) rowErrors.push(`Row ${i + 1}: ${error}`);
        rows.push({ name, email, phone, role, department, error });
      }

      setParsed(rows);
      setErrors(rowErrors);
    };

    reader.readAsText(f);
  };

  const handleImport = async () => {
    if (parsed.length === 0 || errors.length > 0) return;
    try {
      const res = await bulkImport.mutateAsync({ users: parsed });
      setServerErrors(res.errors ?? []);
      if (res.imported && res.imported.length > 0) {
        toast.success(`Imported ${res.imported.length} of ${parsed.length} users.`);
        setImportedCreds(res.imported);
      } else {
        toast.error("No users were imported — check the errors.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk import failed");
    }
  };

  const downloadCreds = () => {
    if (!importedCreds) return;
    downloadCsv(`imported_user_credentials_${Date.now()}.csv`, [
      ["Name", "Email", "Phone", "Role", "Department", "Temporary Password"],
      ...importedCreds.map((c) => [c.name, c.email, c.phone ?? "", c.role, c.department ?? "", c.tempPassword ?? ""]),
    ]);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) resetState(); }}>
      <DialogContent className="sm:max-w-[640px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk User Import</DialogTitle>
          <DialogDescription>
            Upload a CSV of officers / coordinators. Temporary passwords are generated automatically and
            emailed to each user; you can also download them once after import.
          </DialogDescription>
        </DialogHeader>

        {importedCreds ? (
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 p-4 rounded-lg">
              <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
              <div>
                <p className="font-semibold">Import Complete</p>
                <p className="text-xs">Created {importedCreds.length} user account{importedCreds.length > 1 ? "s" : ""}. Credentials were emailed to each user.</p>
              </div>
            </div>

            {serverErrors.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 p-3 rounded-lg text-xs space-y-1 max-h-[140px] overflow-y-auto">
                <p className="font-semibold">{serverErrors.length} row(s) were skipped:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {serverErrors.map((e, idx) => <li key={idx}>{e}</li>)}
                </ul>
              </div>
            )}

            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted text-muted-foreground uppercase font-medium">
                  <tr>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Phone</th>
                    <th className="px-3 py-2">Temp Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {importedCreds.slice(0, 10).map((c, idx) => (
                    <tr key={idx} className="hover:bg-muted/40">
                      <td className="px-3 py-2 font-medium">{c.name}</td>
                      <td className="px-3 py-2">{c.email}</td>
                      <td className="px-3 py-2 font-mono">{c.phone}</td>
                      <td className="px-3 py-2 font-mono text-amber-600 dark:text-amber-400">{c.tempPassword}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {importedCreds.length > 10 && (
                <div className="p-2 text-center text-xs text-muted-foreground bg-muted/20 border-t">
                  Showing first 10 of {importedCreds.length} users — download the CSV for the full list.
                </div>
              )}
            </div>

            <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 p-3 rounded-lg text-xs">
              <strong>Important:</strong> Download these credentials now. Passwords are hashed and cannot be retrieved later.
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2.5">
              <div className="text-xs text-muted-foreground">
                Need the format? Headers: <span className="font-mono">name, email, phone, role, department</span>
                <br />Roles: <span className="font-mono">admin · internship_cell · coordinator</span> (coordinator needs an unassigned department)
              </div>
              <Button variant="outline" size="sm" className="cursor-pointer gap-1.5 shrink-0" onClick={downloadTemplate}>
                <FileDown className="h-3.5 w-3.5" /> Template
              </Button>
            </div>

            <div className="border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center bg-muted/10 hover:bg-muted/20 transition-colors relative">
              <input
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              <Upload className="h-10 w-10 text-muted-foreground mb-2" />
              <p className="text-sm font-medium">{file ? file.name : "Select or drag CSV file here"}</p>
              <p className="text-xs text-muted-foreground mt-1">
                Required columns: name, email, phone, role · optional: department
              </p>
            </div>

            {errors.length > 0 && (
              <div className="bg-destructive/10 border border-destructive/20 text-destructive p-3 rounded-lg text-xs space-y-1 max-h-[150px] overflow-y-auto">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="h-4 w-4" />
                  <span>Fix these before importing:</span>
                </div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {errors.map((e, idx) => <li key={idx}>{e}</li>)}
                </ul>
              </div>
            )}

            {parsed.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground">
                  Preview — {parsed.length} row{parsed.length > 1 ? "s" : ""}
                  {errors.length > 0 ? ` (${errors.length} with errors)` : " (all valid ✓)"}
                </p>
                <div className="border rounded-lg overflow-hidden max-h-[220px] overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted text-muted-foreground uppercase font-medium sticky top-0">
                      <tr>
                        <th className="px-3 py-1.5">Name</th>
                        <th className="px-3 py-1.5">Email</th>
                        <th className="px-3 py-1.5">Phone</th>
                        <th className="px-3 py-1.5">Role</th>
                        <th className="px-3 py-1.5">Department</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {parsed.slice(0, 50).map((p, idx) => (
                        <tr key={idx} className={p.error ? "bg-destructive/5" : "hover:bg-muted/40"}>
                          <td className="px-3 py-1.5 font-medium">{p.name || "—"}</td>
                          <td className="px-3 py-1.5">{p.email || "—"}</td>
                          <td className="px-3 py-1.5 font-mono">{p.phone || "—"}</td>
                          <td className="px-3 py-1.5">{p.role || "—"}</td>
                          <td className="px-3 py-1.5">{p.department || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {importedCreds ? (
            <>
              <Button onClick={downloadCreds} variant="outline" className="gap-2 cursor-pointer">
                <Download className="h-4 w-4" /> Download Credentials CSV
              </Button>
              <Button onClick={() => { onOpenChange(false); resetState(); }} className="cursor-pointer">
                Done
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => { onOpenChange(false); resetState(); }} className="cursor-pointer">
                Cancel
              </Button>
              <Button
                onClick={handleImport}
                disabled={parsed.length === 0 || errors.length > 0 || bulkImport.isPending}
                className="cursor-pointer"
              >
                {bulkImport.isPending ? (
                  <><Loader2 className="h-4 w-4 animate-spin" /> Importing…</>
                ) : (
                  `Import ${parsed.length || ""} Users`
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
