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
    if (response.status === 401 && path !== "/api/auth/login/") {
      window.dispatchEvent(new Event("kds-auth-expired"));
      throw new Error("انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.");
    }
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

export async function apiDownloadBlob(
  path: string,
  filename: string,
  token?: string | null
): Promise<void> {
  const headers: Record<string, string> = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method: "GET",
    headers,
  });

  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new Event("kds-auth-expired"));
      throw new Error("انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.");
    }
    let errorDetail = "تعذر تصدير التقرير المطلوب.";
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

  const blob = await response.blob();
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(blobUrl);
}

