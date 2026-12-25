export const UNREACHABLE = "Could not reach Vaultoryn. Check your connection and try again.";

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string; fields?: Record<string, string> };

/** Calls a `/api/v1` endpoint from the browser. Never throws. */
export async function apiRequest<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: `/api/v1/${string}`,
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 204) return { ok: true, data: undefined as T };
    const json = await response.json();
    if (response.ok) return { ok: true, data: json as T };
    const { message, fields } = json.error;
    return { ok: false, status: response.status, message, fields };
  } catch {
    return { ok: false, status: 0, message: UNREACHABLE };
  }
}
