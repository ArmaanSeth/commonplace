export class ApiError extends Error {
  constructor(message: string, readonly body: { existingId?: string }) {
    super(message);
  }
}

export async function api<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("No connection. Check your network and try again.", {});
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.location.assign("/signin");
  if (!response.ok) throw new ApiError(data.error ?? "Something went wrong.", data);
  return data as T;
}
