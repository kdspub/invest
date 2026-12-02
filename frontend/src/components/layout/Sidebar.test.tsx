import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";

const props = () => ({
  mobileMenuOpen: true,
  setMobileMenuOpen: vi.fn(),
  isAdmin: true,
  screen: "S02" as const,
  setScreen: vi.fn(),
  clearMessages: vi.fn(),
  setSelectedBudget: vi.fn(),
  setShowNotifPanel: vi.fn(),
  onLogout: vi.fn(),
});

describe("Sidebar", () => {
  it("closes the drawer from its own close button", () => {
    const p = props();
    render(<Sidebar {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "إغلاق القائمة" }));
    expect(p.setMobileMenuOpen).toHaveBeenCalledWith(false);
  });

  it("keeps logout outside the scrolling nav, in the footer", () => {
    const { container } = render(<Sidebar {...props()} />);
    const logout = screen.getByRole("button", { name: "تسجيل الخروج" });
    expect(logout.closest(".sidebar-footer")).not.toBeNull();
    expect(container.querySelector(".sidebar-nav")?.contains(logout)).toBe(false);
  });

  it("closes the drawer after choosing a screen", () => {
    const p = props();
    render(<Sidebar {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "لوحة المتابعة" }));
    expect(p.setScreen).toHaveBeenCalledWith("S02");
    expect(p.setMobileMenuOpen).toHaveBeenCalledWith(false);
  });
});
