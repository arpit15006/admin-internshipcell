import type { ApiResponse } from "@admin/shared";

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

export function qs(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}
