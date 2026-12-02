import React, { createRef } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FiltersPanel, FiltersPanelProps } from "./FiltersPanel";

const years = [
  { id: 1, label: "2026" },
  { id: 2, label: "2027" },
];
const subs = [
  { id: 10, name: "الأولى" },
  { id: 11, name: "الثانية" },
];

function setup(overrides: Partial<FiltersPanelProps> = {}) {
  const props: FiltersPanelProps = {
    open: true,
    onClose: vi.fn(),
    anchorRef: createRef<HTMLDivElement>(),
    triggerRef: createRef<HTMLButtonElement>(),
    fiscalYearLabel: "2026",
    onFiscalYearChange: vi.fn(),
    fiscalYears: years,
    scopeId: "all",
    onScopeChange: vi.fn(),
    subsidiaries: subs,
    ...overrides,
  };
  const view = render(<FiltersPanel {...props} />);
  return { props, view };
}

describe("FiltersPanel", () => {
  it("keeps the fields mounted but hidden when closed", () => {
    const { view } = setup({ open: false });
    const panel = view.container.querySelector("#global-filters-panel") as HTMLElement;
    expect(panel).toHaveAttribute("hidden");
    expect(screen.getByLabelText("السنة التجارية:")).toHaveValue("2026");
  });

  it("shows the full warning inside the panel when no year is selected", () => {
    setup({ fiscalYearLabel: "", fiscalYears: [] });
    expect(
      screen.getByText(
        "لا توجد سنوات تجارية؛ لن يُنشأ شيء تلقائياً. أضف سنة من إدارة النظام."
      )
    ).toBeInTheDocument();
  });

  it("changes the year and the scope without closing the panel", () => {
    const { props } = setup();
    fireEvent.change(screen.getByLabelText("السنة التجارية:"), {
      target: { value: "2027" },
    });
    fireEvent.change(screen.getByLabelText("نطاق العرض:"), {
      target: { value: "11" },
    });
    expect(props.onFiscalYearChange).toHaveBeenCalledWith("2027");
    expect(props.onScopeChange).toHaveBeenCalledWith("11");
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("closes on Escape, on the close button, and on an outside click", () => {
    const { props } = setup();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(props.onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "إغلاق الفلاتر" }));
    expect(props.onClose).toHaveBeenCalledTimes(2);

    fireEvent.pointerDown(document.body);
    expect(props.onClose).toHaveBeenCalledTimes(3);
  });

  it("does not close when the click is inside the panel", () => {
    const { props } = setup();
    fireEvent.pointerDown(screen.getByRole("dialog", { name: "الفلاتر العامة" }));
    expect(props.onClose).not.toHaveBeenCalled();
  });
});
