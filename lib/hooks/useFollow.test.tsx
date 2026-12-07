import { renderHook, act, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { useFollow } from "./useFollow";

const insertMock = vi.fn().mockResolvedValue({ error: null });
const deleteEq3Mock = vi.fn().mockResolvedValue({ error: null });
const selectEqMock = vi.fn();

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: { id: "viewer-1" },
    supabase: {
      from: () => ({
        select: () => ({ eq: selectEqMock }),
        insert: (payload: unknown) => insertMock(payload),
        delete: () => ({
          eq: () => ({
            eq: () => ({
              eq: deleteEq3Mock,
            }),
          }),
        }),
      }),
    },
  }),
}));

describe("useFollow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    selectEqMock.mockResolvedValue({
      data: [
        { entity_id: "match-1", entity_type: "match" },
        { entity_id: "org-1", entity_type: "user" },
      ],
      error: null,
    });
  });

  it("loads followedUserIds and toggles user follow state", async () => {
    const { result } = renderHook(() => useFollow());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.followedUserIds.has("org-1")).toBe(true);
    expect(result.current.isFollowing("org-1", "user")).toBe(true);
    expect(result.current.isFollowing("org-2", "user")).toBe(false);

    await act(async () => {
      await result.current.toggleFollow("org-2", "user");
    });

    expect(insertMock).toHaveBeenCalledWith({
      user_id: "viewer-1",
      entity_id: "org-2",
      entity_type: "user",
    });
    expect(result.current.isFollowing("org-2", "user")).toBe(true);

    await act(async () => {
      await result.current.toggleFollow("org-2", "user");
    });

    expect(deleteEq3Mock).toHaveBeenCalledWith("entity_type", "user");
    expect(result.current.isFollowing("org-2", "user")).toBe(false);
  });
});
