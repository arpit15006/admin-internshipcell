import { PAGINATION, type ApiResponse, type Paginated } from "@admin/shared";

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string[]>;
  constructor(message: string, status: number, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  _noRetry?: boolean;
}

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
export function apiUrl(path: string): string {
  return `${API_BASE}/api${path}`;
}

async function raw(path: string, options: RequestOptions = {}): Promise<Response> {
  const { body, _noRetry, headers, ...rest } = options;
  return fetch(apiUrl(path), {
    ...rest,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
    body: body == null ? undefined : JSON.stringify(body),
  });
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  const json = text
    ? (JSON.parse(text) as ApiResponse<T>)
    : ({ success: false, message: "Empty response" } as ApiResponse<T>);
  if (!res.ok || !json.success) {
    const msg = json.success ? "Request failed" : json.message;
    const errs = json.success ? undefined : json.errors;
    throw new ApiError(msg, res.status, errs);
  }
  return json.data;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let res = await raw(path, options);
  if (res.status === 401 && !options._noRetry && !path.startsWith("/auth/")) {
    const refreshed = await raw("/auth/refresh", { method: "POST", _noRetry: true });
    if (refreshed.ok) res = await raw(path, { ...options, _noRetry: true });
  }
  return parse<T>(res);
}

export const api = {
  get: <T>(path: string, opts?: RequestOptions) => apiFetch<T>(path, { ...opts, method: "GET" }),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => apiFetch<T>(path, { ...opts, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => apiFetch<T>(path, { ...opts, method: "PATCH", body }),
  delete: <T>(path: string, opts?: RequestOptions) => apiFetch<T>(path, { ...opts, method: "DELETE" }),
};

/**
 * Every row of a paged list endpoint, as one list. The API caps a page at
 * PAGINATION.MAX_LIMIT, so this reads page 1, then the remaining pages in
 * parallel. Used by the tables that show all records in one scroll.
 */
export async function getAllPages<T>(path: string, query: Record<string, unknown> = {}): Promise<Paginated<T>> {
  const pageOf = (page: number) =>
    api.get<Paginated<T>>(`${path}${qs({ ...query, page, limit: PAGINATION.MAX_LIMIT })}`);
  const first = await pageOf(1);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => pageOf(i + 2)),
  );
  const items = [...first.items, ...rest.flatMap((r) => r.items)];
  return { items, total: first.total, page: 1, limit: items.length, totalPages: 1 };
}

export function qs(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}
