import type { Request, Response } from 'express';
import type { UpdateStudentEnrollmentInput, UpdateStudentOriginInput } from '@admin/shared';
import { repos } from '../repositories';
import * as studentSvc from '../services/studentService';
import { actorFrom } from '../middleware/auth';
import { ok, paginate } from '../utils/http';
import { canonicalDept } from '../db/departmentAliases';

/**
 * Listing of the SHARED `students` and `internships` collections (owned by
 * sibling apps). Lets the Super Admin view the live roster. Simple in-memory
 * pagination + search since these are small reference collections.
 *
 * Reads only, with ONE exception: updateOrigin below, the Admin-only correction
 * of a student's institute + academic department (see services/studentService.ts
 * for why that write lives in this portal).
 */

function readPage(req: Request) {
  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? '20'), 10) || 20));
  const search = String(req.query.search ?? '').trim().toLowerCase();
  return { page, limit, search };
}

export const roster = {
  students: async (req: Request, res: Response) => {
    const { page, limit, search } = readPage(req);
    let items: Record<string, unknown>[] = (await repos.students.all()).map((s) => ({
      ...s,
      department: canonicalDept(String(s.department ?? '')),
    }));
    if (search) {
      items = items.filter((s) =>
        [s.studentName, s.enrollmentNumber, s.email, s.department]
          .map((v) => String(v ?? '').toLowerCase())
          .some((v) => v.includes(search)),
      );
    }
    const start = (page - 1) * limit;
    return ok(res, paginate(items.slice(start, start + limit), items.length, page, limit));
  },

  /** PATCH /students/:id — Admin-only institute + department correction. */
  updateOrigin: async (req: Request, res: Response) =>
    ok(
      res,
      await studentSvc.updateStudentOrigin(actorFrom(req), req.params.id, req.body as UpdateStudentOriginInput),
      'Institute and department updated',
    ),

  studentDetail: async (req: Request, res: Response) =>
    ok(res, await studentSvc.getStudentDetail(req.params.id)),

  updateEnrollment: async (req: Request, res: Response) => {
    const input = req.body as UpdateStudentEnrollmentInput;
    const student = await studentSvc.updateStudentEnrollment(actorFrom(req), req.params.id, input);
    return ok(
      res,
      student,
      input.enrollmentNumber ? 'Enrollment number updated' : 'Enrollment number released',
    );
  },

  internships: async (req: Request, res: Response) => {
    const { page, limit, search } = readPage(req);
    let items: Record<string, unknown>[] = (await repos.internships.all()).map((i) => ({
      ...i,
      companyDepartment: canonicalDept(String(i.companyDepartment ?? '')),
    }));
    if (search) {
      items = items.filter((i) =>
        [i.internshipTitle, i.companyDepartment, i.mentorName]
          .map((v) => String(v ?? '').toLowerCase())
          .some((v) => v.includes(search)),
      );
    }
    const start = (page - 1) * limit;
    return ok(res, paginate(items.slice(start, start + limit), items.length, page, limit));
  },
};
