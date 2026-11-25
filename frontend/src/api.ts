/**
 * API client helper communicating with the Django REST Framework backend.
 */

export interface AuthUser {
  id: number;
  username: string;
  role: string;
  is_admin: boolean;
  subsidiary_ids: number[];
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorDetail = "حدث خطأ أثناء تنفيذ العملية.";
    try {
      const data = await response.json();
      if (data && typeof data.detail === "string") {
        errorDetail = data.detail;
      }
    } catch {
      // keep default Arabic error message
    }
    throw new Error(errorDetail);
  }

  return (await response.json()) as T;
}
