/**
 * Canonical department names for the shared Parul Internship database.
 *
 * Sibling apps historically used a mix of short ("Internship", "TEC") and long
 * ("Internship Cell", "TEC Cell") forms for the same department. We canonicalize
 * to the LONG form (the official department name used by the departments/cells/
 * internships collections). Extra cells (CDC, SWC) that have no department record
 * are given a reasonable canonical name too.
 *
 * Used both to normalize stored data (seed/normalize script) and to make reads
 * tolerant of either form.
 */
export const DEPARTMENT_CANONICAL: Record<string, string> = {
  Internship: 'Internship Cell',
  'Internship Cell': 'Internship Cell',
  TEC: 'TEC Cell',
  'TEC Cell': 'TEC Cell',
  CDC: 'CDC Cell',
  'CDC Cell': 'CDC Cell',
  SWC: 'SWC Cell',
  'SWC Cell': 'SWC Cell',
};

/** Map any department-like value to its canonical long-form name. */
export function canonicalDept(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  return DEPARTMENT_CANONICAL[value] ?? value;
}
