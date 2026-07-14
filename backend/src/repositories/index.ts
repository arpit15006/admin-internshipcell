import { env } from '../config/env';
import type {
  AdvertisementRepository,
  ApplicationRepository,
  AuditLogRepository,
  CellRepository,
  DepartmentRepository,
  EmailLogRepository,
  InternshipRepository,
  NotificationRepository,
  SecurityEventRepository,
  SessionRepository,
  SettingsRepository,
  StudentRepository,
  UserRepository,
} from './types';

import { jsonUserRepo } from './json/userRepo';
import { jsonDepartmentRepo } from './json/departmentRepo';
import { jsonCellRepo } from './json/cellRepo';
import {
  jsonAdvertisementRepo,
  jsonApplicationRepo,
  jsonAuditRepo,
  jsonEmailRepo,
  jsonNotificationRepo,
  jsonSecurityRepo,
  jsonSessionRepo,
  jsonSettingsRepo,
  jsonStudentRepo,
  jsonInternshipRepo,
} from './json/systemRepos';

import {
  mongoUserRepo,
  mongoDepartmentRepo,
  mongoCellRepo,
  mongoAdvertisementRepo,
  mongoApplicationRepo,
  mongoAuditRepo,
  mongoEmailRepo,
  mongoSecurityRepo,
  mongoSessionRepo,
  mongoNotificationRepo,
  mongoSettingsRepo,
  mongoStudentRepo,
  mongoInternshipRepo,
} from './mongo';

interface Repositories {
  users: UserRepository;
  departments: DepartmentRepository;
  cells: CellRepository;
  advertisements: AdvertisementRepository;
  applications: ApplicationRepository;
  students: StudentRepository;
  internships: InternshipRepository;
  audit: AuditLogRepository;
  emails: EmailLogRepository;
  security: SecurityEventRepository;
  sessions: SessionRepository;
  notifications: NotificationRepository;
  settings: SettingsRepository;
}

function build(): Repositories {
  if (env.db === 'mongo') {
    // Mongoose-backed implementations (shared parul_internship_system DB).
    return {
      users: mongoUserRepo,
      departments: mongoDepartmentRepo,
      cells: mongoCellRepo,
      advertisements: mongoAdvertisementRepo,
      applications: mongoApplicationRepo,
      students: mongoStudentRepo,
      internships: mongoInternshipRepo,
      audit: mongoAuditRepo,
      emails: mongoEmailRepo,
      security: mongoSecurityRepo,
      sessions: mongoSessionRepo,
      notifications: mongoNotificationRepo,
      settings: mongoSettingsRepo,
    };
  }
  return {
    users: jsonUserRepo,
    departments: jsonDepartmentRepo,
    cells: jsonCellRepo,
    advertisements: jsonAdvertisementRepo,
    applications: jsonApplicationRepo,
    students: jsonStudentRepo,
    internships: jsonInternshipRepo,
    audit: jsonAuditRepo,
    emails: jsonEmailRepo,
    security: jsonSecurityRepo,
    sessions: jsonSessionRepo,
    notifications: jsonNotificationRepo,
    settings: jsonSettingsRepo,
  };
}

export const repos = build();
export type { Repositories };
