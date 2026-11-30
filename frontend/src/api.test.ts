import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiFetch,
  getAccessToken,
  logoutSession,
  refreshAccessToken,
  restoreSession,
  setAccessToken,
} from "./api";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const adminUser = {
  id: 1,
  username: "مدير",
  role: "admin",
  is_admin: true,
  subsidiary_ids: [1],
};

describe("C1 — الجلسة ورمز التحديث", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setAccessToken(null);
    window.localStorage?.clear();
    document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  });

  it("يجدد صامتاً عند 401 ثم يعيد الطلب مرة واحدة بالرمز الجديد", async () => {
    document.cookie = "csrftoken=csrf-1";
    const sent: (string | undefined)[] = [];
    let firstCall = true;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/auth/refresh/") {
        return json({ access: "access-2", user: adminUser });
      }
      const headers = (init?.headers ?? {}) as Record<string, string>;
      sent.push(headers.Authorization);
      if (firstCall) {
        firstCall = false;
        return json({ detail: "expired" }, 401);
      }
      return json({ ok: true });
    });

    setAccessToken("access-1");
    const result = await apiFetch<{ ok: boolean }>("/api/companies/", {}, "access-1");

    expect(result.ok).toBe(true);
    expect(sent).toEqual(["Bearer access-1", "Bearer access-2"]);
  });

  it("يرسل رمز CSRF من الكوكي عند التجديد ولا يكتب شيئاً في localStorage", async () => {
    document.cookie = "csrftoken=csrf-2";
    let csrfHeader: string | undefined;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (String(input) === "/api/auth/refresh/") {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        csrfHeader = headers["X-CSRFToken"];
        return json({ access: "access-3", user: adminUser });
      }
      return json({});
    });

    const ok = await refreshAccessToken();

    expect(ok).toBe(true);
    expect(csrfHeader).toBe("csrf-2");
    expect(window.localStorage?.length ?? 0).toBe(0);
  });

  it("يعلن انتهاء الجلسة إذا فشل التجديد", async () => {
    const expired = vi.fn();
    window.addEventListener("kds-auth-expired", expired);
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input) === "/api/auth/refresh/") {
        return json({ detail: "no" }, 401);
      }
      return json({ detail: "expired" }, 401);
    });

    await expect(apiFetch("/api/companies/", {}, "access-x")).rejects.toThrow(
      "انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً."
    );
    expect(expired).toHaveBeenCalledTimes(1);
    window.removeEventListener("kds-auth-expired", expired);
  });

  it("يجدد مرة واحدة فقط عند عدة 401 متوازية", async () => {
    let refreshCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/auth/refresh/") {
        refreshCalls += 1;
        return json({ access: "access-parallel", user: adminUser });
      }
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (headers.Authorization !== "Bearer access-parallel") {
        return json({ detail: "expired" }, 401);
      }
      return json({ ok: url });
    });

    setAccessToken("access-old");
    const results = await Promise.all([
      apiFetch<{ ok: string }>("/api/companies/"),
      apiFetch<{ ok: string }>("/api/participants/"),
      apiFetch<{ ok: string }>("/api/budgets/"),
    ]);

    expect(refreshCalls).toBe(1);
    expect(results.map((r) => r.ok)).toEqual([
      "/api/companies/",
      "/api/participants/",
      "/api/budgets/",
    ]);
  });

  it("لا يبقي رمز وصول بعد تسجيل الخروج حتى لو فشل الطلب", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));
    setAccessToken("access-before-logout");

    await logoutSession();

    expect(getAccessToken()).toBeNull();
  });

  it("يستعيد الجلسة بعد تحديث الصفحة عبر كوكي التحديث و /api/auth/me/", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input) === "/api/auth/refresh/") {
        return json({ access: "access-4", user: adminUser });
      }
      if (String(input) === "/api/auth/me/") {
        return json(adminUser);
      }
      return json({});
    });

    const restored = await restoreSession();

    expect(restored?.username).toBe("مدير");
    expect(window.localStorage?.length ?? 0).toBe(0);
  });
});
