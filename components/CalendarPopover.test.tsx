import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LanguageProvider } from "@/lib/i18n";
import CalendarPopover from "./CalendarPopover";

describe("CalendarPopover localization", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders localized labels in English", () => {
    render(
      <LanguageProvider>
        <CalendarPopover
          selectedDay="2026-12-25"
          todayKey="2026-12-26"
          onSelectDay={vi.fn()}
          activeDays={new Set()}
          locale="en"
        />
      </LanguageProvider>
    );
    const trigger = screen.getByRole("button", { name: "Pick a date" });
    fireEvent.click(trigger);
    expect(screen.getByRole("button", { name: "Previous month" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next month" })).toBeInTheDocument();
    expect(screen.getByText("Jump to Today")).toBeInTheDocument();
  });

  it("renders localized labels in Spanish", () => {
    localStorage.setItem("scoreboard_locale", "es");
    render(
      <LanguageProvider>
        <CalendarPopover
          selectedDay="2026-12-25"
          todayKey="2026-12-26"
          onSelectDay={vi.fn()}
          activeDays={new Set()}
          locale="es"
        />
      </LanguageProvider>
    );
    const trigger = screen.getByRole("button", { name: "Elegir fecha" });
    fireEvent.click(trigger);
    expect(screen.getByRole("button", { name: "Mes anterior" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mes siguiente" })).toBeInTheDocument();
    expect(screen.getByText("Ir a Hoy")).toBeInTheDocument();
  });
});
