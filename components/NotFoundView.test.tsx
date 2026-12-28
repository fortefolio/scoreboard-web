import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/lib/i18n";
import NotFoundView from "./NotFoundView";

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ alt, ...props }: any) => <img alt={alt || ""} {...props} />,
}));

describe("NotFoundView localization", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders in English by default", () => {
    render(
      <LanguageProvider>
        <NotFoundView />
      </LanguageProvider>
    );
    expect(screen.getByText("Out of bounds")).toBeInTheDocument();
    expect(screen.getByText("This page is off the court")).toBeInTheDocument();
    expect(screen.getByText("Back to live feeds")).toBeInTheDocument();
  });

  it("renders in Spanish when locale is es", () => {
    localStorage.setItem("scoreboard_locale", "es");
    render(
      <LanguageProvider>
        <NotFoundView />
      </LanguageProvider>
    );
    expect(screen.getByText("Fuera de juego")).toBeInTheDocument();
    expect(screen.getByText("Esta página se salió de la pista")).toBeInTheDocument();
    expect(screen.getByText("Ver partidos en vivo")).toBeInTheDocument();
  });
});
