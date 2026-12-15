import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createSupabaseMock } from "@/tests/helpers/supabase-mock";

const routerPush = vi.fn();
const routerReplace = vi.fn();
let searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: routerPush,
    replace: routerReplace,
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => searchParams,
  usePathname: () => "/",
  useParams: () => ({}),
}));

const supabaseMock = createSupabaseMock();
vi.mock("@/lib/supabase/client", () => ({
  getSupabaseBrowserClient: () => supabaseMock,
}));

const toastError = vi.fn();
const toastSuccess = vi.fn();
const toastInfo = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    error: (...args: unknown[]) => toastError(...args),
    success: (...args: unknown[]) => toastSuccess(...args),
    info: (...args: unknown[]) => toastInfo(...args),
  },
}));

import { AuthProvider } from "@/components/AuthProvider";
import Home from "./page";

const renderHome = async () => {
  const result = render(
    <AuthProvider initialUser={null}>
      <Home />
    </AuthProvider>
  );
  // Let initial fetchLiveMatches / fetchFeaturedTournaments effects settle to
  // avoid act() warnings about post-render state updates.
  await waitFor(() => expect(supabaseMock.from).toHaveBeenCalled());
  return result;
};

const resetState = () => {
  searchParams = new URLSearchParams();
  supabaseMock.__resetResponses();
  supabaseMock.auth.signInWithPassword.mockClear();
  supabaseMock.auth.signUp.mockClear();
  supabaseMock.auth.signInWithPassword.mockImplementation(() =>
    Promise.resolve({ data: { user: null, session: null }, error: null } as any)
  );
  supabaseMock.auth.signUp.mockImplementation(() =>
    Promise.resolve({ data: { user: null, session: null }, error: null } as any)
  );
  routerPush.mockClear();
  routerReplace.mockClear();
  toastError.mockClear();
  toastSuccess.mockClear();
  toastInfo.mockClear();
};

describe("Home — auth modal visibility", () => {
  beforeEach(resetState);

  it("does not show the modal when no ?auth= param is set", async () => {
    await renderHome();
    expect(screen.queryByPlaceholderText(/enter your email/i)).not.toBeInTheDocument();
  });

  it("shows the login modal when ?auth=login", async () => {
    searchParams = new URLSearchParams({ auth: "login" });
    await renderHome();
    expect(screen.getByPlaceholderText(/enter your email/i)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/choose a username/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^sign in$/i })).toBeInTheDocument();
  });

  it("shows the signup modal with username + confirm password when ?auth=signup", async () => {
    searchParams = new URLSearchParams({ auth: "signup" });
    await renderHome();
    expect(screen.getByPlaceholderText(/choose a username/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/confirm your password/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^sign up$/i })).toBeInTheDocument();
  });
});

describe("Home — signup validation", () => {
  beforeEach(resetState);

  it("rejects an empty username with a toast and no API call", async () => {
    searchParams = new URLSearchParams({ auth: "signup" });
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "Password123!");
    await user.type(screen.getByPlaceholderText(/confirm your password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));

    expect(toastError).toHaveBeenCalledWith("Username is required");
    expect(supabaseMock.auth.signUp).not.toHaveBeenCalled();
  });

  it("rejects short passwords with a toast and no API call", async () => {
    searchParams = new URLSearchParams({ auth: "signup" });
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/choose a username/i), "alice");
    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "short7");
    await user.type(screen.getByPlaceholderText(/confirm your password/i), "short7");
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));

    expect(toastError).toHaveBeenCalledWith(
      "Password must be at least 8 characters long (15+ character passphrase recommended)."
    );
    expect(supabaseMock.auth.signUp).not.toHaveBeenCalled();
  });

  it("rejects mismatched passwords with a toast and no API call", async () => {
    searchParams = new URLSearchParams({ auth: "signup" });
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/choose a username/i), "alice");
    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "Password123!");
    await user.type(screen.getByPlaceholderText(/confirm your password/i), "Different456!");
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));

    expect(toastError).toHaveBeenCalledWith("Passwords do not match");
    expect(supabaseMock.auth.signUp).not.toHaveBeenCalled();
  });

  it("rejects an already-taken username (uniqueness check returns a row)", async () => {
    searchParams = new URLSearchParams({ auth: "signup" });
    // Username check: maybeSingle() returns { data: existing, error: null }
    supabaseMock.__queueResponse("users", { data: { id: "existing-user" }, error: null });
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/choose a username/i), "alice");
    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "Password123!");
    await user.type(screen.getByPlaceholderText(/confirm your password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Username already taken. Please choose another one.")
    );
    expect(supabaseMock.auth.signUp).not.toHaveBeenCalled();
  });
});

describe("Home — happy paths", () => {
  beforeEach(resetState);

  it("calls signUp with display_name metadata when username is free", async () => {
    searchParams = new URLSearchParams({ auth: "signup" });
    // Username check returns no row → uniqueness passes
    supabaseMock.__queueResponse("users", { data: null, error: null });
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/choose a username/i), "  alice  ");
    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "Password123!");
    await user.type(screen.getByPlaceholderText(/confirm your password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));

    await waitFor(() => expect(supabaseMock.auth.signUp).toHaveBeenCalled());
    expect(supabaseMock.auth.signUp).toHaveBeenCalledWith({
      email: "alice@example.com",
      password: "Password123!",
      options: { data: { display_name: "alice", locale: "en" } },
    });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
  });

  it("logs in and redirects to ?next= when present", async () => {
    searchParams = new URLSearchParams({ auth: "login", next: "/my-matches" });
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "password123");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() =>
      expect(supabaseMock.auth.signInWithPassword).toHaveBeenCalledWith({
        email: "alice@example.com",
        password: "password123",
      })
    );
    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/my-matches"));
    expect(toastSuccess).toHaveBeenCalledWith("Welcome back!");
  });

  it("does not navigate after login when no ?next= is present", async () => {
    searchParams = new URLSearchParams({ auth: "login" });
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "password123");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => expect(supabaseMock.auth.signInWithPassword).toHaveBeenCalled());
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("ignores external or protocol-relative ?next= URLs to prevent open redirects", async () => {
    searchParams = new URLSearchParams({ auth: "login", next: "https://evil.example.com" });
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "password123");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => expect(supabaseMock.auth.signInWithPassword).toHaveBeenCalled());
    expect(routerPush).not.toHaveBeenCalled();
  });
});

describe("Home — auth errors", () => {
  beforeEach(resetState);

  it("surfaces the supabase error message and keeps the modal open", async () => {
    searchParams = new URLSearchParams({ auth: "login" });
    supabaseMock.auth.signInWithPassword.mockImplementationOnce(() =>
      Promise.resolve({ data: { user: null, session: null }, error: { message: "Invalid login credentials" } } as any)
    );
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "wrong");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Invalid login credentials"));
    // Modal still mounted
    expect(screen.getByPlaceholderText(/enter your email/i)).toBeInTheDocument();
  });

  it("shows duplicate email error when signUp returns a user with empty identities array", async () => {
    searchParams = new URLSearchParams({ auth: "signup" });
    supabaseMock.__queueResponse("users", { data: null, error: null });
    supabaseMock.auth.signUp.mockImplementationOnce(() =>
      Promise.resolve({
        data: { user: { id: "u1", identities: [] } as any, session: null },
        error: null,
      })
    );
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/choose a username/i), "alice");
    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "Password123!");
    await user.type(screen.getByPlaceholderText(/confirm your password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("An account with this email already exists.")
    );
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("does not redirect to ?next= after signup when session is null (pending email confirmation)", async () => {
    searchParams = new URLSearchParams({ auth: "signup", next: "/my-matches" });
    supabaseMock.__queueResponse("users", { data: null, error: null });
    supabaseMock.auth.signUp.mockImplementationOnce(() =>
      Promise.resolve({
        data: { user: { id: "u1", identities: [{ id: "id1" }] } as any, session: null },
        error: null,
      })
    );
    const user = userEvent.setup();
    await renderHome();

    await user.type(screen.getByPlaceholderText(/choose a username/i), "alice");
    await user.type(screen.getByPlaceholderText(/enter your email/i), "alice@example.com");
    await user.type(screen.getByPlaceholderText(/enter your password/i), "Password123!");
    await user.type(screen.getByPlaceholderText(/confirm your password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(routerPush).not.toHaveBeenCalled();
  });
});

describe("Home — tabs & tournaments sorting", () => {
  beforeEach(resetState);

  it("renders tournaments tab and sorts without runtime reference errors", async () => {
    supabaseMock.__queueResponse("matches", {
      data: [
        {
          id: "m1",
          sport_type: "Tennis",
          status: "ongoing",
          participants: [{ name: "Alpha" }, { name: "Beta" }],
          created_at: new Date().toISOString(),
        },
      ],
      error: null,
    });
    supabaseMock.__queueResponse("tournaments", {
      data: [
        {
          id: "t1",
          name: "Championship Alpha",
          sport_type: "Tennis",
          status: "scheduled",
          start_date: new Date().toISOString(),
          created_at: new Date().toISOString(),
        },
        {
          id: "t2",
          name: "Championship Beta",
          sport_type: "Basketball",
          status: "ongoing",
          start_date: new Date(Date.now() - 10000).toISOString(),
          created_at: new Date(Date.now() - 10000).toISOString(),
        },
      ],
      error: null,
    });

    searchParams = new URLSearchParams({ tab: "tournaments" });
    const user = userEvent.setup();
    await renderHome();

    // Tournaments should render in the list
    await waitFor(() => {
      expect(screen.getAllByText("Championship Alpha")[0]).toBeInTheDocument();
      expect(screen.getAllByText("Championship Beta")[0]).toBeInTheDocument();
    });

    // Clicking on a tournament row should navigate to /tournament/t1
    const tournamentElements = screen.getAllByText("Championship Alpha");
    await user.click(tournamentElements[tournamentElements.length - 1]);
    expect(routerPush).toHaveBeenCalledWith("/tournament/t1");
  });

  it("navigates to match page when clicking on a match table row", async () => {
    supabaseMock.__queueResponse("matches", {
      data: [
        {
          id: "match-123",
          sport_type: "Basketball",
          status: "ongoing",
          participants: [{ name: "SL Benfica" }, { name: "FC Porto" }],
          created_at: new Date().toISOString(),
        },
      ],
      error: null,
    });
    supabaseMock.__queueResponse("tournaments", { data: [], error: null });

    const user = userEvent.setup();
    await renderHome();

    await waitFor(() => {
      expect(screen.getAllByText("SL Benfica")[0]).toBeInTheDocument();
    });

    const matchElements = screen.getAllByText("SL Benfica");
    await user.click(matchElements[matchElements.length - 1]);
    expect(routerPush).toHaveBeenCalledWith("/match/match-123");
  });
});

describe("Home — modal toggling", () => {
  beforeEach(resetState);

  it("toggles login → signup via the footer link", async () => {
    searchParams = new URLSearchParams({ auth: "login" });
    const user = userEvent.setup();
    await renderHome();
    expect(screen.getByRole("button", { name: /^sign in$/i })).toBeInTheDocument();

    // Footer toggle: "Don't have an account? Sign Up"
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));

    expect(screen.getByPlaceholderText(/choose a username/i)).toBeInTheDocument();
  });
});

describe("Home — guest landing preview", () => {
  beforeEach(resetState);

  it("picks max 1 match per tournament (prioritizing ongoing), caps at 6, and renders flat without group headers or + New Match", async () => {
    const now = new Date().toISOString();
    supabaseMock.__queueResponse("matches", {
      data: [
        {
          id: "dup-sched",
          tournament_id: "t-dup",
          sport_type: "Tennis",
          status: "scheduled",
          participants: [{ name: "Dup Scheduled A" }, { name: "Dup Scheduled B" }],
          tournaments: { name: "Dup Open" },
          created_at: now,
        },
        {
          id: "dup-live",
          tournament_id: "t-dup",
          sport_type: "Tennis",
          status: "ongoing",
          participants: [{ name: "Dup Live A" }, { name: "Dup Live B" }],
          tournaments: { name: "Dup Open" },
          created_at: now,
        },
        {
          id: "m-2",
          tournament_id: "t-2",
          sport_type: "Padel",
          status: "ongoing",
          participants: [{ name: "Padel Live A" }, { name: "Padel Live B" }],
          tournaments: { name: "Padel Cup" },
          created_at: now,
        },
        {
          id: "m-3",
          tournament_id: null,
          sport_type: "Football",
          status: "ongoing",
          participants: [{ name: "Standalone 1 A" }, { name: "Standalone 1 B" }],
          created_at: now,
        },
        {
          id: "m-4",
          tournament_id: null,
          sport_type: "Basketball",
          status: "scheduled",
          participants: [{ name: "Standalone 2 A" }, { name: "Standalone 2 B" }],
          created_at: now,
        },
        {
          id: "m-5",
          tournament_id: "t-5",
          sport_type: "Volleyball",
          status: "scheduled",
          participants: [{ name: "Volley A" }, { name: "Volley B" }],
          tournaments: { name: "Volley Cup" },
          created_at: now,
        },
        {
          id: "m-6",
          tournament_id: null,
          sport_type: "Tennis",
          status: "completed",
          participants: [{ name: "Completed 6 A" }, { name: "Completed 6 B" }],
          created_at: now,
        },
        {
          id: "m-7-overflow",
          tournament_id: null,
          sport_type: "Tennis",
          status: "completed",
          participants: [{ name: "Overflow 7 A" }, { name: "Overflow 7 B" }],
          created_at: now,
        },
      ],
      error: null,
    });
    supabaseMock.__queueResponse("tournaments", { data: [], error: null });

    await renderHome();

    await waitFor(() => {
      expect(screen.getAllByText("Dup Live A").length).toBeGreaterThan(0);
    });

    // Ongoing match from t-dup is chosen over scheduled match from t-dup
    expect(screen.queryByText("Dup Scheduled A")).not.toBeInTheDocument();
    // Capped at 6 records total (7th match excluded)
    expect(screen.queryByText("Overflow 7 A")).not.toBeInTheDocument();
    // Flat ungrouped list (no collapsible tournament group headers) and no + New Match CTA
    expect(screen.queryByRole("button", { name: /new match/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { expanded: true })).not.toBeInTheDocument();
  });

  it("filters tournaments by location_city and location_country in search", async () => {
    const user = userEvent.setup();
    searchParams = new URLSearchParams({ tab: "tournaments" });
    supabaseMock.auth.getUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "u@test.com" } as any },
      error: null,
    });
    supabaseMock.__queueResponse("matches", { data: [], error: null });
    supabaseMock.__queueResponse("tournaments", {
      data: [
        {
          id: "t-lisboa",
          sport_type: "Padel",
          status: "scheduled",
          name: "Club Cup Alpha",
          location_city: "Lisboa",
          location_country: "Portugal",
          start_date: "2026-12-20T10:00:00Z",
          organizer: { username: "org1" },
        },
        {
          id: "t-madrid",
          sport_type: "Padel",
          status: "scheduled",
          name: "Club Cup Beta",
          location_city: "Madrid",
          location_country: "Spain",
          start_date: "2026-12-20T10:00:00Z",
          organizer: { username: "org2" },
        },
      ],
      error: null,
    });

    try {
      render(
        <AuthProvider initialUser={{ id: "user-1", email: "u@test.com" } as any}>
          <Home />
        </AuthProvider>
      );

      await waitFor(() => {
        expect(screen.getAllByText("Club Cup Alpha")[0]).toBeInTheDocument();
        expect(screen.getAllByText("Club Cup Beta")[0]).toBeInTheDocument();
      });

      const searchInput = await screen.findByPlaceholderText(/search matches/i);
      await user.type(searchInput, "Lisboa");

      expect(screen.getAllByText("Club Cup Alpha")[0]).toBeInTheDocument();
      expect(screen.queryByText("Club Cup Beta")).not.toBeInTheDocument();
    } finally {
      supabaseMock.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: null,
      });
    }
  });
});

