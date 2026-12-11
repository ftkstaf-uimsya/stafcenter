export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function readJson<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(body.error || `Permintaan gagal (HTTP ${res.status}).`, res.status);
  return body;
}

export async function getJson<T>(url: string): Promise<T> {
  return readJson<T>(await fetch(url, { cache: "no-store" }));
}

export async function postJson<T>(url: string, body: unknown = {}): Promise<T> {
  return readJson<T>(
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

export async function patchJson<T>(url: string, body: unknown): Promise<T> {
  return readJson<T>(
    await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

export async function postForm<T>(url: string, form: FormData): Promise<T> {
  return readJson<T>(await fetch(url, { method: "POST", body: form }));
}

export const errorMessage = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);
