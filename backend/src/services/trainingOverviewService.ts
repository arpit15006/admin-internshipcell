import { TrainingModel, ApplicationModel, StudentModel, CellModel } from '../db/models';

/**
 * Super-admin, read-only overview of ALL trainings across every cell. Trainings
 * are owned by the Coordinator Portal; the admin only READS the shared
 * `trainings` collection and joins student / application / cell context so the
 * super admin can monitor every cell's training pipeline in one place.
 */
export interface TrainingOverviewRow {
  id: string;
  studentName: string;
  enrollmentNumber: string;
  /** Student's academic department (from their profile / application form). */
  department: string;
  /** Administrative department (of the 78) the training runs in. */
  trainingDepartment: string;
  mentorName: string;
  trainingModule: string;
  status: string; // ACTIVE / COMPLETED / PENDING
  applicationStatus: string;
  attendance: number | null;
  startDate: string;
  endDate: string | null;
  completedAt: string | null;
}

export interface TrainingsOverview {
  items: TrainingOverviewRow[];
  total: number;
  active: number;
  completed: number;
  byDepartment: { department: string; total: number; active: number; completed: number }[];
}

const s = (v: unknown): string => (v == null ? '' : String(v));

export async function getTrainingsOverview(): Promise<TrainingsOverview> {
  const [trainings, apps, students, cells] = await Promise.all([
    // Trainings detached by an "undo rejection" in TEC are history, not live trainings.
    TrainingModel.find({ supersededAt: { $exists: false } }).lean(),
    ApplicationModel.find({}).lean(),
    StudentModel.find({}).lean(),
    CellModel.find({}).lean(),
  ]);

  const appById = new Map<string, Record<string, unknown>>();
  for (const a of apps as Record<string, unknown>[]) {
    if (a.id) appById.set(s(a.id), a);
    if (a.applicationId) appById.set(s(a.applicationId), a);
  }
  const studentBy = new Map<string, Record<string, unknown>>();
  for (const st of students as Record<string, unknown>[]) {
    for (const k of [st.id, st.studentId, st.enrollmentNumber]) if (k) studentBy.set(s(k), st);
  }
  const cellById = new Map<string, Record<string, unknown>>();
  for (const c of cells as Record<string, unknown>[]) if (c.id) cellById.set(s(c.id), c);

  const items: TrainingOverviewRow[] = (trainings as Record<string, unknown>[]).map((t) => {
    const app = appById.get(s(t.applicationId));
    const stu =
      studentBy.get(s(t.studentId)) ||
      (app && (studentBy.get(s(app.studentId)) || studentBy.get(s(app.enrollmentNumber))));
    // Department-based routing (post cell→department restructure). Legacy
    // records that only carry assignedCellId fall back to the old cell's name.
    const legacyCellId = s(t.assignedCellId || (app && app.assignedCellId) || '');
    const legacyCell = cellById.get(legacyCellId);
    const trainingDepartment =
      s(t.assignedDepartment || (app && app.assignedDepartment) || '') ||
      s((legacyCell && legacyCell.name) || '');
    return {
      id: s(t.id || t.trainingId),
      studentName: s((stu && (stu.studentName || stu.name)) || (app && app.studentName) || '—') || '—',
      enrollmentNumber:
        s((stu && stu.enrollmentNumber) || (app && app.enrollmentNumber) || '—') || '—',
      department:
        s(
          (stu && stu.department) ||
            (app && (app.department || (app.formData as Record<string, unknown> | undefined)?.departmentName)) ||
            '—',
        ) || '—',
      trainingDepartment: trainingDepartment || '—',
      mentorName: s(t.mentorName || '—') || '—',
      trainingModule: s(t.trainingModule || t.objectives || '—') || '—',
      status: (s(t.status || t.trainingStatus || 'PENDING') || 'PENDING').toUpperCase(),
      applicationStatus: s((app && (app.status || app.applicationStatus)) || '—') || '—',
      attendance: t.attendance == null ? null : Number(t.attendance),
      startDate: s(t.startDate || t.joiningDate || ''),
      endDate: t.endDate ? s(t.endDate) : null,
      completedAt: t.completedAt ? s(t.completedAt) : null,
    };
  });

  const active = items.filter((i) => i.status === 'ACTIVE').length;
  const completed = items.filter((i) => i.status === 'COMPLETED').length;

  const deptMap = new Map<string, { department: string; total: number; active: number; completed: number }>();
  for (const i of items) {
    const key = i.trainingDepartment;
    const row = deptMap.get(key) || { department: key, total: 0, active: 0, completed: 0 };
    row.total += 1;
    if (i.status === 'ACTIVE') row.active += 1;
    if (i.status === 'COMPLETED') row.completed += 1;
    deptMap.set(key, row);
  }

  return { items, total: items.length, active, completed, byDepartment: [...deptMap.values()] };
}
