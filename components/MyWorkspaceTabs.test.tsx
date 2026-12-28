import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/lib/i18n";
import { MyWorkspaceTabs } from "./MyWorkspaceTabs";

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("MyWorkspaceTabs localization", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders tabs in English by default", () => {
    render(
      <LanguageProvider>
        <MyWorkspaceTabs activeTab="my-matches" />
      </LanguageProvider>
    );
    expect(screen.getByText("My Matches")).toBeInTheDocument();
    expect(screen.getByText("My Tournaments")).toBeInTheDocument();
    expect(screen.getByText("Umpiring")).toBeInTheDocument();
  });

  it("renders tabs in Spanish when locale is es", () => {
    localStorage.setItem("scoreboard_locale", "es");
    render(
      <LanguageProvider>
        <MyWorkspaceTabs activeTab="umpiring" />
      </LanguageProvider>
    );
    expect(screen.getByText("Mis Partidos")).toBeInTheDocument();
    expect(screen.getByText("Mis Torneos")).toBeInTheDocument();
    expect(screen.getByText("Arbitraje")).toBeInTheDocument();
  });

  it("renders tabs in Portuguese when locale is pt", () => {
    localStorage.setItem("scoreboard_locale", "pt");
    render(
      <LanguageProvider>
        <MyWorkspaceTabs activeTab="my-tournaments" />
      </LanguageProvider>
    );
    expect(screen.getByText("Os Meus Jogos")).toBeInTheDocument();
    expect(screen.getByText("Os Meus Torneios")).toBeInTheDocument();
    expect(screen.getByText("Arbitragem")).toBeInTheDocument();
  });
});
