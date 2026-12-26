/** Every request to the ClinicFlow server goes through here. The session is an HttpOnly cookie, so no token is ever handled in this code. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Status 0 means the server couldn't be reached. */
export async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T | null> {
  const unreachable = () => new ApiError("Can’t reach the ClinicFlow server. Check your connection and try again.", 0);
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
      body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    });
  } catch {
    throw unreachable();
  }
  if (response.status === 204) return null;
  // Anything that isn't JSON came from something in between, such as a proxy whose server is down.
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!data) throw unreachable();
  if (!response.ok) throw new ApiError(data.error ?? "Something went wrong. Try again.", response.status);
  return data;
}
