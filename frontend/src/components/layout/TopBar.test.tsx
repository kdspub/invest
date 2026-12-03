import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TopBar, TopBarProps } from "./TopBar";

const baseProps = (overrides: Partial<TopBarProps> = {}): TopBarProps => ({
  setMobileMenuOpen: vi.fn(),
  mobileMenuOpen: false,
  globalFyLabel: "2026",
  setGlobalFyLabel: vi.fn(),
  fiscalYears: [{ id: 1, label: "2026" }],
  globalSubId: "all",
  setGlobalSubId: vi.fn(),
  subsidiaries: [{ id: 10, name: "الأولى" }],
  setShowNotifPanel: vi.fn(),
  pendingCount: 3,
  user: { username: "admin" } as any,
  isAdmin: true,
  ...overrides,
});

describe("TopBar", () => {
  it("summarises the current filters and opens the panel", () => {
    render(<TopBar {...baseProps()} />);
    const button = screen.getByRole("button", { name: /الفلاتر/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("2026 · عرض المجموعة كاملة")).toBeInTheDocument();

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("dialog", { name: "الفلاتر العامة" })
    ).toBeInTheDocument();
  });

  it("marks the filters button when no fiscal year is selected", () => {
    const { container } = render(
      <TopBar {...baseProps({ globalFyLabel: "", fiscalYears: [] })} />
    );
    expect(screen.getByText("اختر السنة · عرض المجموعة كاملة")).toBeInTheDocument();
    expect(container.querySelector(".filters-warning-dot")).not.toBeNull();
  });

  it("closes the filters panel when the mobile menu opens", () => {
    const { rerender } = render(<TopBar {...baseProps()} />);
    fireEvent.click(screen.getByRole("button", { name: /الفلاتر/ }));
    const panel = document.getElementById("global-filters-panel") as HTMLElement;
    expect(panel).not.toHaveAttribute("hidden");

    rerender(<TopBar {...baseProps({ mobileMenuOpen: true })} />);
    expect(panel).toHaveAttribute("hidden");
  });
});
