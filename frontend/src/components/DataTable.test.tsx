import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { DataTable } from "./DataTable";

const head = (
  <>
    <th>الشركة</th>
    <th>المبلغ</th>
  </>
);

const row = (
  <tr key="1">
    <td>شركة KDS</td>
    <td>1,500,000.00 د.ج</td>
  </tr>
);

describe("A4 — جدول موحد", () => {
  it("يعرض الصفوف والرأس عندما تكون البيانات جاهزة", () => {
    render(
      <DataTable caption="الميزانيات" head={head} colSpan={2}>
        {row}
      </DataTable>
    );
    expect(screen.getByRole("region", { name: "الميزانيات" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "شركة KDS" })).toBeInTheDocument();
    expect(screen.queryByText("لا توجد بيانات لعرضها.")).toBeNull();
  });

  it("يعرض حالة التحميل بدل الصفوف", () => {
    render(
      <DataTable caption="الجدول" head={head} colSpan={2} loading>
        {row}
      </DataTable>
    );
    expect(screen.getByText("جارٍ تحميل البيانات…")).toBeInTheDocument();
    expect(screen.queryByText("شركة KDS")).toBeNull();
  });

  it("يعرض الخطأ مع زر إعادة المحاولة", () => {
    const retry = vi.fn();
    render(
      <DataTable caption="الجدول" head={head} colSpan={2} error="انقطع الاتصال" onRetry={retry}>
        {row}
      </DataTable>
    );
    expect(screen.getByRole("alert").textContent).toContain("انقطع الاتصال");
    fireEvent.click(screen.getByRole("button", { name: "إعادة المحاولة" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("يعرض رسالة فراغ عربية عند غياب البيانات", () => {
    render(
      <DataTable caption="الجدول" head={head} colSpan={2} isEmpty>
        {row}
      </DataTable>
    );
    expect(screen.getByText("لا توجد بيانات لعرضها.")).toBeInTheDocument();
    expect(screen.queryByText("شركة KDS")).toBeNull();
  });
});
