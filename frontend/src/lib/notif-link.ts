/**
 * Notifications live in a shared collection written by every portal, so their
 * `link` may point at routes that only exist in the TEC portal (e.g.
 * `/applications/:id`, `/advertisements/:id`). Navigating to those from the
 * Admin app 404s. This maps a stored link to a safe Admin destination:
 *
 *  - unknown route (applications, advertisements, …) → null (render non-clickable)
 *  - a list route with an id but no detail page (departments/:id) → the list page
 *  - a valid detail route (users/:id) or a plain list route → the link unchanged
 */
const ADMIN_LIST_ROUTES = new Set([
  "dashboard",
  "users",
  "departments",
  "trainings",
  "analytics",
  "reports",
  "audit-logs",
  "emails",
  "security",
  "notifications",
  "settings",
]);

// Route segments that have a dynamic detail page ([id]) in the Admin app.
const ADMIN_DETAIL_ROUTES = new Set(["users"]);

export function adminNotifHref(link?: string | null): string | null {
  if (!link) return null;
  const segs = link.split("/").filter(Boolean);
  const seg = segs[0];
  const id = segs[1];
  if (!seg || !ADMIN_LIST_ROUTES.has(seg)) return null;
  if (id && !ADMIN_DETAIL_ROUTES.has(seg)) return `/${seg}`;
  return link;
}
