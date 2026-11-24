import ExcelJS from 'exceljs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { ReportQuery, ReportType } from '@admin/shared';
import { ROLE_LABELS, applicationStatusLabel } from '@admin/shared';
import { repos } from '../repositories';
import { toSafeUser } from '../utils/auth';

export interface ReportFile {
  buffer: Buffer;
  filename: string;
  contentType: string;
}
export interface ReportTable {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}

async function buildTable(type: ReportType, q: ReportQuery): Promise<ReportTable> {
  switch (type) {
    case 'users': {
      // Same rule as the roster: the break-glass account is not listed. Its
      // ACTIONS still appear in the Audit Report — only the account roster
      // leaves it out.
      let users = (await repos.users.all())
        .filter((u) => !u.isDeleted && (u as { isBreakGlass?: boolean }).isBreakGlass !== true)
        .map(toSafeUser);
      if (q.role) users = users.filter((u) => u.role === q.role);
      if (q.department) users = users.filter((u) => u.department === q.department);
      return {
        title: 'User Report',
        columns: ['Name', 'Email', 'Role', 'Department', 'Status', 'Created', 'Last Login'],
        rows: users.map((u) => [
          u.name, u.email, ROLE_LABELS[u.role], u.department ?? '—', u.status,
          u.createdAt.slice(0, 10), u.lastLoginAt ? u.lastLoginAt.slice(0, 10) : 'Never',
        ]),
      };
    }
    case 'departments': {
      const depts = (await repos.departments.all()).filter((d) => !d.isDeleted);
      return {
        title: 'Department Report',
        columns: ['Name', 'Code', 'Coordinator', 'Status', 'Users', 'Created'],
        rows: depts.map((d) => [d.name, d.code, d.coordinatorName ?? '—', d.status, d.userCount, d.createdAt.slice(0, 10)]),
      };
    }
    case 'internships': {
      const ads = await repos.advertisements.all();
      return {
        title: 'Internship Report',
        columns: ['Title', 'Department', 'Vacancy', 'Status', 'Applications', 'Created By'],
        rows: ads.map((a) => [a.title, a.department, a.vacancy, a.status, a.applicationsCount, a.createdByName]),
      };
    }
    case 'selections': {
      let apps = await repos.applications.all();
      if (q.department) apps = apps.filter((a) => a.department === q.department);
      const sel = apps.filter((a) => a.status === 'Selected For Training');
      return {
        title: 'Selection Report',
        columns: ['Student', 'Enrollment', 'Department', 'CGPA', 'Status', 'Advertisement'],
        rows: sel.map((a) => [a.studentName, a.enrollmentNumber, a.department, a.cgpa, applicationStatusLabel(a.status), a.advertisementTitle]),
      };
    }
    case 'training': {
      let apps = await repos.applications.all();
      if (q.department) apps = apps.filter((a) => a.department === q.department);
      const train = apps.filter(
        (a) => a.status === 'Training In Progress' || a.status === 'Training Completed',
      );
      return {
        title: 'Training Report',
        columns: ['Student', 'Enrollment', 'Department', 'Status', 'Training ID', 'Training Department'],
        rows: train.map((a) => [
          a.studentName,
          a.enrollmentNumber,
          a.department,
          applicationStatusLabel(a.status),
          a.trainingId ?? '—',
          a.assignedDepartment ?? a.assignedCellId ?? '—',
        ]),
      };
    }
    case 'placements': {
      let apps = await repos.applications.all();
      if (q.department) apps = apps.filter((a) => a.department === q.department);
      const place = apps.filter((a) => a.status === 'Ready To Join' || a.status === 'Joined');
      return {
        title: 'Placements Report',
        columns: ['Student', 'Enrollment', 'Department', 'Status', 'Training Department'],
        rows: place.map((a) => [
          a.studentName,
          a.enrollmentNumber,
          a.department,
          applicationStatusLabel(a.status),
          a.assignedDepartment ?? a.assignedCellId ?? '—',
        ]),
      };
    }
    case 'emails': {
      const emails = await repos.emails.all();
      return {
        title: 'Email Report',
        columns: ['Recipient', 'Template', 'Subject', 'Status', 'Sent By', 'Sent At'],
        rows: emails.map((e) => [e.recipientName, e.template, e.subject, e.deliveryStatus, e.sentByName, e.sentAt.slice(0, 16).replace('T', ' ')]),
      };
    }
    case 'security': {
      const events = await repos.security.all();
      return {
        title: 'Security Report',
        columns: ['Type', 'User', 'IP', 'Severity', 'Message', 'Timestamp'],
        rows: events.map((e) => [e.type, e.userName ?? '—', e.ip, e.severity, e.message, e.timestamp.slice(0, 16).replace('T', ' ')]),
      };
    }
    case 'audit':
    default: {
      const logs = await repos.audit.all();
      return {
        title: 'Audit Report',
        columns: ['Action', 'User', 'Role', 'Entity', 'Entity Id', 'IP', 'Timestamp'],
        rows: logs.map((l) => [l.action, l.userName, l.role, l.entity, l.entityId, l.ip, l.timestamp.slice(0, 16).replace('T', ' ')]),
      };
    }
  }
}

function toCsv(table: ReportTable): Buffer {
  const escape = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [table.columns.map(escape).join(','), ...table.rows.map((r) => r.map(escape).join(','))];
  return Buffer.from(lines.join('\n'), 'utf-8');
}

async function toExcel(table: ReportTable): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Admin Portal';
  wb.created = new Date();
  const ws = wb.addWorksheet(table.title.slice(0, 31));
  ws.addRow([table.title]);
  ws.mergeCells(1, 1, 1, Math.max(1, table.columns.length));
  ws.getRow(1).font = { size: 14, bold: true };
  ws.addRow([]);
  const header = ws.addRow(table.columns);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
    cell.alignment = { vertical: 'middle' };
  });
  for (const row of table.rows) ws.addRow(row);
  ws.columns.forEach((col) => {
    let max = 12;
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      max = Math.max(max, String(cell.value ?? '').length + 2);
    });
    col.width = Math.min(45, max);
  });
  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

async function toPdf(table: ReportTable): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageW = 792;
  const pageH = 612;
  const margin = 40;
  const accent = rgb(0.31, 0.275, 0.898);
  let pdfPage = doc.addPage([pageW, pageH]);
  let y = pageH - margin;
  const colCount = table.columns.length;
  const usableW = pageW - margin * 2;
  const colW = usableW / colCount;

  const drawHeader = () => {
    pdfPage.drawText('Super Admin Portal', { x: margin, y, size: 10, font, color: rgb(0.5, 0.5, 0.5) });
    y -= 22;
    pdfPage.drawText(table.title, { x: margin, y, size: 18, font: bold, color: accent });
    pdfPage.drawText(`Generated ${new Date().toISOString().slice(0, 10)} · ${table.rows.length} records`, { x: margin, y: y - 16, size: 9, font, color: rgb(0.55, 0.55, 0.55) });
    y -= 38;
    pdfPage.drawRectangle({ x: margin, y: y - 4, width: usableW, height: 20, color: accent });
    table.columns.forEach((c, i) => {
      pdfPage.drawText(String(c).slice(0, Math.floor(colW / 5)), { x: margin + i * colW + 4, y: y + 2, size: 8, font: bold, color: rgb(1, 1, 1) });
    });
    y -= 24;
  };
  drawHeader();
  for (const row of table.rows) {
    if (y < margin + 30) {
      pdfPage = doc.addPage([pageW, pageH]);
      y = pageH - margin;
      drawHeader();
    }
    row.forEach((cell, i) => {
      pdfPage.drawText(String(cell).slice(0, Math.floor(colW / 4.5)), { x: margin + i * colW + 4, y, size: 8, font, color: rgb(0.13, 0.15, 0.19) });
    });
    y -= 16;
    pdfPage.drawLine({ start: { x: margin, y: y + 6 }, end: { x: margin + usableW, y: y + 6 }, thickness: 0.4, color: rgb(0.9, 0.91, 0.93) });
  }
  const bytes = await doc.save();
  return Buffer.from(bytes);
}

export async function generateReport(type: ReportType, format: 'excel' | 'csv' | 'pdf', query: ReportQuery): Promise<ReportFile> {
  const table = await buildTable(type, query);
  const base = `${type}-report-${new Date().toISOString().slice(0, 10)}`;
  if (format === 'csv') return { buffer: toCsv(table), filename: `${base}.csv`, contentType: 'text/csv' };
  if (format === 'pdf') return { buffer: await toPdf(table), filename: `${base}.pdf`, contentType: 'application/pdf' };
  return {
    buffer: await toExcel(table),
    filename: `${base}.xlsx`,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}

export async function previewReport(type: ReportType, query: ReportQuery): Promise<ReportTable> {
  return buildTable(type, query);
}
