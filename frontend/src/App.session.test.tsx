import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";

const adminUser = {
  id: 1,
  username: "مدير",
  role: "admin",
  is_admin: true,
  subsidiary_ids: [1],
};

/** Minimal API surface the shell touches after sign-in. */
const installFetch = (loginBody: unknown) => {
  const calls: { url: string; method: string }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method });
      if (url === "/api/auth/login/") {
        return new Response(JSON.stringify(loginBody), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "/api/auth/refresh/" || url === "/api/auth/logout/") {
        return new Response(JSON.stringify({ detail: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "/api/dashboard/") {
        return new Response(JSON.stringify({ cards: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
  );
  return calls;
};

describe("C1 — الجلسة في الواجهة", () => {
  it("يفرغ حقل كلمة المرور بعد انتهاء الجلسة ويحفظ الجلسة دون localStorage", async () => {
    installFetch({ access: "access-1", user: adminUser });
    render(<App />);

    fireEvent.change(await screen.findByLabelText("اسم المستخدم"), {
      target: { value: "مدير" },
    });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "دخول إلى النظام" }));

    await waitFor(() => expect(screen.queryByLabelText("كلمة المرور")).toBeNull());

    fireEvent(window, new Event("kds-auth-expired"));

    const password = (await screen.findByLabelText("كلمة المرور")) as HTMLInputElement;
    expect(password.value).toBe("");
    expect(window.localStorage?.getItem("kds_token") ?? null).toBeNull();
  });

  it("يستعيد الجلسة بعد تحديث الصفحة عبر كوكي التحديث", async () => {
    const calls = installFetch({ access: "access-2", user: adminUser });
    vi.mocked(globalThis.fetch).mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        calls.push({ url, method });
        if (url === "/api/auth/refresh/") {
          return new Response(JSON.stringify({ access: "access-3", user: adminUser }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url === "/api/auth/me/") {
          return new Response(JSON.stringify(adminUser), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url === "/api/dashboard/") {
          return new Response(JSON.stringify({ cards: {} }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
    );

    render(<App />);

    await waitFor(() => expect(screen.queryByLabelText("كلمة المرور")).toBeNull());
    expect(screen.getByRole("button", { name: "تسجيل الخروج" })).toBeInTheDocument();
    expect(calls.some((call) => call.url === "/api/auth/refresh/")).toBe(true);
  });
});
