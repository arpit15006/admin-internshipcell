"use client";

import { useState } from "react";
import { Loader2, Upload, AlertCircle, CheckCircle2, Download } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useBulkImport } from "@/lib/queries/users";

interface ParsedUser {
  name: string;
  email: string;
  role: string;
  department: string | null;
  error?: string;
}

export function BulkImportDialog({
  open, onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const bulkImport = useBulkImport();
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedUser[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [importedCreds, setImportedCreds] = useState<{ name: string; email: string; role: string; tempPassword?: string }[] | null>(null);

  const resetState = () => {
    setFile(null);
    setParsed([]);
    setErrors([]);
    setImportedCreds(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setImportedCreds(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        setErrors(["CSV must have a header row and at least one data row."]);
        return;
      }

      // Parse headers
      const headers = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/^["']|["']$/g, ""));
      const nameIdx = headers.indexOf("name");
      const emailIdx = headers.indexOf("email");
      const roleIdx = headers.indexOf("role");
      const deptIdx = headers.indexOf("department");

      if (nameIdx === -1 || emailIdx === -1 || roleIdx === -1) {
        setErrors(["CSV headers must include 'name', 'email', and 'role'."]);
        return;
      }

      const rows: ParsedUser[] = [];
      const rowErrors: string[] = [];

      for (let i = 1; i < lines.length; i++) {
        // Parse CSV row respecting potential double quotes (simple regex CSV parser)
        const rowData = lines[i].match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || lines[i].split(",");
        const cleanRow = rowData.map(v => v.trim().replace(/^["']|["']$/g, ""));

        const name = cleanRow[nameIdx] || "";
        const email = cleanRow[emailIdx] || "";
        const role = cleanRow[roleIdx] || "";
        const department = deptIdx !== -1 ? cleanRow[deptIdx] || null : null;

        let error: string | undefined;

        if (!name) {
          error = "Missing name";
        } else if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          error = "Invalid email format";
        } else if (!["student", "coordinator", "internship_cell", "admin"].includes(role)) {
          error = "Role must be 'student', 'coordinator', 'internship_cell', or 'admin'";
        }

        if (error) {
          rowErrors.push(`Row ${i + 1}: ${error}`);
        }

        rows.push({ name, email, role, department, error });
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
      toast.success(`Bulk import completed successfully.`);
      if (res.imported && res.imported.length > 0) {
        setImportedCreds(res.imported);
      } else {
        onOpenChange(false);
        resetState();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk import failed");
    }
  };

  const downloadCreds = () => {
    if (!importedCreds) return;
    const csvContent = "data:text/csv;charset=utf-8,"
      + ["Name,Email,Role,Temporary Password", ...importedCreds.map(c => `"${c.name}","${c.email}","${c.role}","${c.tempPassword ?? ''}"`)].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `imported_user_credentials_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) resetState(); }}>
      <DialogContent className="sm:max-w-[600px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk User Import</DialogTitle>
          <DialogDescription>
            Upload a CSV file containing user details. System will automatically generate random credentials.
          </DialogDescription>
        </DialogHeader>

        {importedCreds ? (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 p-4 rounded-lg">
              <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
              <div>
                <p className="font-semibold">Import Complete!</p>
                <p className="text-xs">Successfully created {importedCreds.length} user accounts.</p>
              </div>
            </div>

            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted text-muted-foreground uppercase font-medium">
                  <tr>
                    <th className="px-4 py-2">Name</th>
                    <th className="px-4 py-2">Email</th>
                    <th className="px-4 py-2">Temp Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {importedCreds.slice(0, 10).map((c, idx) => (
                    <tr key={idx} className="hover:bg-muted/40">
                      <td className="px-4 py-2 font-medium">{c.name}</td>
                      <td className="px-4 py-2">{c.email}</td>
                      <td className="px-4 py-2 font-mono text-amber-600 dark:text-amber-400">{c.tempPassword}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {importedCreds.length > 10 && (
                <div className="p-2 text-center text-xs text-muted-foreground bg-muted/20 border-t">
                  Showing first 10 of {importedCreds.length} users.
                </div>
              )}
            </div>

            <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 p-3 rounded-lg text-xs">
              <strong>Important:</strong> Copy or download these credentials now. These passwords are not stored in plain text and cannot be retrieved later.
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <div className="border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center bg-muted/10 hover:bg-muted/20 transition-colors relative">
              <input
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              <Upload className="h-10 w-10 text-muted-foreground mb-2" />
              <p className="text-sm font-medium">
                {file ? file.name : "Select or drag CSV file here"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                CSV must contain name, email, role, and optional department columns
              </p>
            </div>

            {errors.length > 0 && (
              <div className="bg-destructive/10 border border-destructive/20 text-destructive p-3 rounded-lg text-xs space-y-1 max-h-[150px] overflow-y-auto">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="h-4 w-4" />
                  <span>Validation errors found:</span>
                </div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {errors.map((e, idx) => <li key={idx}>{e}</li>)}
                </ul>
              </div>
            )}

            {parsed.length > 0 && errors.length === 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground">CSV Preview (First 5 Rows):</p>
                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted text-muted-foreground uppercase font-medium">
                      <tr>
                        <th className="px-4 py-1.5">Name</th>
                        <th className="px-4 py-1.5">Email</th>
                        <th className="px-4 py-1.5">Role</th>
                        <th className="px-4 py-1.5">Dept</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {parsed.slice(0, 5).map((p, idx) => (
                        <tr key={idx} className="hover:bg-muted/40">
                          <td className="px-4 py-1.5 font-medium">{p.name}</td>
                          <td className="px-4 py-1.5">{p.email}</td>
                          <td className="px-4 py-1.5 capitalize">{p.role}</td>
                          <td className="px-4 py-1.5">{p.department || "-"}</td>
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
                <Download className="h-4 w-4" /> Download CSV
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
