import mongoose from 'mongoose';
import { AsyncLocalStorage } from 'async_hooks';
import type { Request } from 'express';
import { logger } from '../config/logger';

export interface RequestContext {
  req: Request;
}

export const contextStore = new AsyncLocalStorage<RequestContext>();

// Centralized configuration mapping Logical Collection -> Alias Collections
export const COLLECTION_ALIASES: Record<string, string[]> = {
  applications: ['applications', 'studentApplications', 'internshipApplications'],
  internships: ['internships', 'advertisements', 'postedInternships'],
  advertisements: ['advertisements', 'internships', 'postedInternships'],
  students: ['students', 'studentProfiles'],
  users: ['users', 'admins', 'coordinators', 'cellUsers'],
  notifications: ['notifications', 'alerts', 'messages'],
  emailLogs: ['emailLogs', 'mailLogs'],
  auditLogs: ['auditLogs', 'activityLogs'],
  securityEvents: ['securityEvents', 'securityLogs'],
  departments: ['departments', 'department'],
  cells: ['cells', 'internshipCells', 'tecCells'],
};

/** Normalize field names on equivalent business entities. */
export function normalizeDoc(logicalName: string, doc: any): any {
  if (!doc) return doc;
  
  const mapped = { ...doc };

  // Common maps helper
  const mapField = (keys: string[], targetKey: string) => {
    for (const key of keys) {
      if (mapped[key] !== undefined) {
        mapped[targetKey] = mapped[key];
        break;
      }
    }
  };

  // Populate multiple options for maximum compatibility across portals
  const titleVal = mapped.title ?? mapped.jobTitle ?? mapped.internshipTitle ?? mapped.advertisementTitle;
  if (titleVal !== undefined) {
    mapped.title = titleVal;
    mapped.internshipTitle = titleVal;
    mapped.advertisementTitle = titleVal;
  }

  const nameVal = mapped.studentName ?? mapped.fullName ?? mapped.name ?? mapped.userName;
  if (nameVal !== undefined) {
    mapped.studentName = nameVal;
    mapped.name = nameVal;
    mapped.fullName = nameVal;
  }

  const deptVal = mapped.department ?? mapped.departmentName ?? mapped.dept ?? mapped.companyDepartment;
  if (deptVal !== undefined) {
    mapped.department = deptVal;
    mapped.departmentName = deptVal;
    mapped.dept = deptVal;
    mapped.companyDepartment = deptVal;
  }

  const companyVal = mapped.company ?? mapped.companyName ?? mapped.organization;
  if (companyVal !== undefined) {
    mapped.company = companyVal;
    mapped.companyName = companyVal;
    mapped.organization = companyVal;
  }

  const dateVal = mapped.createdAt ?? mapped.created_on ?? mapped.date ?? mapped.appliedDate ?? mapped.sentAt ?? mapped.timestamp;
  if (dateVal !== undefined) {
    mapped.createdAt = dateVal;
    mapped.created_on = dateVal;
    mapped.date = dateVal;
    mapped.appliedDate = dateVal;
    mapped.sentAt = dateVal;
    mapped.timestamp = dateVal;
  }

  const statusVal = mapped.status ?? mapped.applicationStatus ?? mapped.state ?? mapped.deliveryStatus;
  if (statusVal !== undefined) {
    mapped.status = statusVal;
    mapped.applicationStatus = statusVal;
    mapped.state = statusVal;
    mapped.deliveryStatus = statusVal;
  }

  const emailVal = mapped.email ?? mapped.emailAddress ?? mapped.loginId ?? mapped.recipient;
  if (emailVal !== undefined) {
    mapped.email = emailVal;
    mapped.emailAddress = emailVal;
    mapped.loginId = emailVal;
    mapped.recipient = emailVal;
  }

  const phoneVal = mapped.phone ?? mapped.mobile ?? mapped.contactNumber;
  if (phoneVal !== undefined) {
    mapped.phone = phoneVal;
    mapped.mobile = phoneVal;
    mapped.contactNumber = phoneVal;
  }

  // Normalize advertisement / internship specific fields to prevent undefined UI errors
  if (logicalName === 'advertisements' || logicalName === 'internships') {
    mapped.requiredSkills = mapped.requiredSkills ?? mapped.skills ?? mapped.skillsRequired ?? [];
    if (!Array.isArray(mapped.requiredSkills)) {
      mapped.requiredSkills = [];
    }
    mapped.stipend = mapped.stipend ?? '';
    mapped.duration = mapped.duration ?? '';
    mapped.vacancy = mapped.vacancy ?? 0;
    mapped.venue = mapped.venue ?? '';
    mapped.interviewDate = mapped.interviewDate ?? '';
    mapped.interviewTime = mapped.interviewTime ?? '';
    mapped.applicationDeadline = mapped.applicationDeadline ?? '';
    mapped.description = mapped.description ?? '';
    mapped.responsibilities = mapped.responsibilities ?? '';
    mapped.eligibilityCriteria = mapped.eligibilityCriteria ?? '';
  }

  // Force id to string fallback to _id
  if (mapped.id == null && mapped._id != null) {
    mapped.id = typeof mapped._id === 'string' ? mapped._id : String(mapped._id);
  }

  return mapped;
}

/** Get stable identifier for deduplication. */
export function getEntityId(doc: any): string | null {
  const idKeys = [
    'id', '_id', 'applicationId', 'studentId', 'internshipId', 'advertisementId',
    'departmentId', 'cellId', 'notificationId', 'auditId', 'securityEventId', 'emailLogId'
  ];
  for (const key of idKeys) {
    if (doc[key] !== undefined && doc[key] !== null) {
      return String(doc[key]);
    }
  }
  return null;
}

/** Duplicates priority comparison. */
export function compareDuplicates(a: any, b: any): number {
  // 1. Prefer non-deleted
  const aDel = a.isDeleted === true || a.deleted === true;
  const bDel = b.isDeleted === true || b.deleted === true;
  if (aDel && !bDel) return 1;
  if (!aDel && bDel) return -1;

  // 2. Ignore archived / Prefer active
  const aArchived = a.status === 'archived' || a.state === 'archived' || a.status === 'Archived';
  const bArchived = b.status === 'archived' || b.state === 'archived' || b.status === 'Archived';
  if (aArchived && !bArchived) return 1;
  if (!aArchived && bArchived) return -1;

  const aActive = a.status === 'active' || a.state === 'active' || a.status === 'Active';
  const bActive = b.status === 'active' || b.state === 'active' || b.status === 'Active';
  if (aActive && !bActive) return -1;
  if (!aActive && bActive) return 1;

  // 3. Prefer approved
  const aApproved = a.status === 'approved' || a.status === 'Approved' || a.state === 'approved';
  const bApproved = b.status === 'approved' || b.status === 'Approved' || b.state === 'approved';
  if (aApproved && !bApproved) return -1;
  if (!aApproved && bApproved) return 1;

  // 4. Prefer newest
  const aTime = new Date(a.updatedAt || a.createdAt || a.date || 0).getTime();
  const bTime = new Date(b.updatedAt || b.createdAt || b.date || 0).getTime();
  if (aTime !== bTime) {
    return bTime - aTime;
  }

  // 5. Prefer most complete doc (keys count)
  const aKeys = Object.keys(a).length;
  const bKeys = Object.keys(b).length;
  return bKeys - aKeys;
}

/** The Core Universal MongoDB compatibility, aggregation, and isolation query runner */
export async function aggregateCollection(logicalName: string, filter: Record<string, any> = {}): Promise<any[]> {
  const db = mongoose.connection.db;
  if (!db) {
    return [];
  }

  // 1. Discover equivalent collections
  const existingCollections = new Set(
    (await db.listCollections().toArray()).map((c) => c.name)
  );

  const aliases = COLLECTION_ALIASES[logicalName] || [logicalName];
  const activeCollections = aliases.filter((name) => existingCollections.has(name));
  
  if (activeCollections.length === 0) {
    activeCollections.push(logicalName);
  }

  // 2. Query in parallel
  const results = await Promise.all(
    activeCollections.map(async (colName) => {
      try {
        const docs = await db.collection(colName).find(filter).toArray();
        return docs.map((doc) => normalizeDoc(logicalName, doc));
      } catch (err) {
        logger.error(`[COMPATIBILITY] Failed to query raw collection: ${colName}`, { err });
        return [];
      }
    })
  );

  // 3. Merge & Deduplicate
  const merged: any[] = [];
  const groups = new Map<string, any[]>();
  let totalRecords = 0;

  for (const list of results) {
    for (const doc of list) {
      totalRecords++;
      const id = getEntityId(doc);
      if (id) {
        if (!groups.has(id)) {
          groups.set(id, []);
        }
        groups.get(id)!.push(doc);
      } else {
        merged.push(doc);
      }
    }
  }

  let duplicatesRemoved = 0;
  for (const [id, docs] of groups.entries()) {
    if (docs.length > 1) {
      docs.sort(compareDuplicates);
      duplicatesRemoved += docs.length - 1;
      logger.info(`[COMPATIBILITY] Duplicate detected for ID ${id}`, {
        logicalName,
        collections: activeCollections,
        count: docs.length,
        selected: docs[0],
      });
    }
    merged.push(docs[0]);
  }

  if (duplicatesRemoved > 0) {
    logger.info(`[COMPATIBILITY] Merged ${logicalName}`, {
      collections: activeCollections,
      recordsMerged: totalRecords,
      duplicatesRemoved,
      selectedSource: activeCollections[0],
    });
  }

  // 4. Role-based Data Isolation
  const context = contextStore.getStore();
  const user = context?.req?.user;

  if (user && user.role === 'internship_cell') {
    // Return only records belonging to the logged-in cell officer
    // Let's resolve the user's cell and departments first
    let cells = await db.collection('cells').find({
      $or: [
        { officerId: user.sub },
        { loginId: user.email },
        { coordinatorName: user.name },
        { id: user.sub }
      ]
    }).toArray();

    // Fallback: if no cell document matches this specific officer account (e.g. default officer),
    // let them access all departments mapped to any cell so they can see all data.
    if (cells.length === 0) {
      cells = await db.collection('cells').find().toArray();
    }

    const depts = Array.from(
      new Set(
        cells.flatMap((c) => {
          const rawDepts = c.departments || c.department || [];
          return Array.isArray(rawDepts) ? rawDepts : [rawDepts];
        })
      )
    );

    // Fallback: If no explicit cell departments were found, look up user's own department,
    // or fallback to 'Internship Cell' as the default for the Internship Cell Portal
    if (depts.length === 0) {
      const userDoc = await db.collection('users').findOne({
        $or: [
          { id: user.sub },
          { email: user.email }
        ]
      });
      if (userDoc && userDoc.department) {
        depts.push(userDoc.department);
      } else {
        depts.push('Internship Cell');
      }
    }

    return merged.filter((doc) => {
      // Isolation filters
      if (logicalName === 'departments') {
        return depts.includes(doc.name);
      }
      if (logicalName === 'cells') {
        return cells.some((c) => c.id === doc.id || c.cellId === doc.id);
      }
      if (logicalName === 'users') {
        return doc.id === user.sub || (doc.role === 'student' && depts.includes(doc.department));
      }
      if (logicalName === 'notifications') {
        return doc.userId === user.sub || doc.type === 'system';
      }
      if (logicalName === 'emailLogs') {
        return doc.to === user.email || depts.includes(doc.department);
      }
      if (logicalName === 'auditLogs') {
        return doc.userId === user.sub;
      }
      if (logicalName === 'securityEvents') {
        return doc.userId === user.sub;
      }
      // Dashboard, Applications, Students, Internships, Advertisements
      if (doc.department) {
        return depts.includes(doc.department);
      }
      return true;
    });
  }

  return merged;
}
