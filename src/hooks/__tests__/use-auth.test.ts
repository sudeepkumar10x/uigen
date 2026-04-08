import { describe, test, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAuth } from "@/hooks/use-auth";

// Mock next/navigation
const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

// Mock server actions
vi.mock("@/actions", () => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("@/actions/get-projects", () => ({
  getProjects: vi.fn(),
}));

vi.mock("@/actions/create-project", () => ({
  createProject: vi.fn(),
}));

vi.mock("@/lib/anon-work-tracker", () => ({
  getAnonWorkData: vi.fn(),
  clearAnonWork: vi.fn(),
}));

import { signIn as signInAction, signUp as signUpAction } from "@/actions";
import { getProjects } from "@/actions/get-projects";
import { createProject } from "@/actions/create-project";
import { getAnonWorkData, clearAnonWork } from "@/lib/anon-work-tracker";

describe("useAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // Initial state
  // ---------------------------------------------------------------------------

  test("returns isLoading=false initially", () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.isLoading).toBe(false);
  });

  test("exposes signIn and signUp functions", () => {
    const { result } = renderHook(() => useAuth());
    expect(typeof result.current.signIn).toBe("function");
    expect(typeof result.current.signUp).toBe("function");
  });

  // ---------------------------------------------------------------------------
  // signIn — happy paths
  // ---------------------------------------------------------------------------

  test("signIn: sets isLoading true during call and false after", async () => {
    let resolveAction!: (v: any) => void;
    (signInAction as any).mockReturnValue(
      new Promise((r) => (resolveAction = r))
    );
    (getProjects as any).mockResolvedValue([]);
    (createProject as any).mockResolvedValue({ id: "new-1" });
    (getAnonWorkData as any).mockReturnValue(null);

    const { result } = renderHook(() => useAuth());

    let signInPromise: Promise<any>;
    act(() => {
      signInPromise = result.current.signIn("a@b.com", "password");
    });

    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      resolveAction({ success: true });
      await signInPromise;
    });

    expect(result.current.isLoading).toBe(false);
  });

  test("signIn: returns the action result", async () => {
    const actionResult = { success: true };
    (signInAction as any).mockResolvedValue(actionResult);
    (getProjects as any).mockResolvedValue([{ id: "p1" }]);
    (getAnonWorkData as any).mockReturnValue(null);

    const { result } = renderHook(() => useAuth());

    let returned: any;
    await act(async () => {
      returned = await result.current.signIn("a@b.com", "secret123");
    });

    expect(returned).toEqual(actionResult);
    expect(signInAction).toHaveBeenCalledWith("a@b.com", "secret123");
  });

  test("signIn failure: returns error result without navigating", async () => {
    const actionResult = { success: false, error: "Invalid credentials" };
    (signInAction as any).mockResolvedValue(actionResult);

    const { result } = renderHook(() => useAuth());

    let returned: any;
    await act(async () => {
      returned = await result.current.signIn("a@b.com", "wrong");
    });

    expect(returned).toEqual(actionResult);
    expect(mockPush).not.toHaveBeenCalled();
    expect(createProject).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // signUp — happy paths
  // ---------------------------------------------------------------------------

  test("signUp: calls signUpAction with correct credentials", async () => {
    (signUpAction as any).mockResolvedValue({ success: true });
    (getProjects as any).mockResolvedValue([{ id: "p1" }]);
    (getAnonWorkData as any).mockReturnValue(null);

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.signUp("new@user.com", "newpass1");
    });

    expect(signUpAction).toHaveBeenCalledWith("new@user.com", "newpass1");
  });

  test("signUp: sets isLoading true during call and false after", async () => {
    let resolveAction!: (v: any) => void;
    (signUpAction as any).mockReturnValue(
      new Promise((r) => (resolveAction = r))
    );
    (getProjects as any).mockResolvedValue([]);
    (createProject as any).mockResolvedValue({ id: "new-1" });
    (getAnonWorkData as any).mockReturnValue(null);

    const { result } = renderHook(() => useAuth());

    let signUpPromise: Promise<any>;
    act(() => {
      signUpPromise = result.current.signUp("a@b.com", "password");
    });

    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      resolveAction({ success: true });
      await signUpPromise;
    });

    expect(result.current.isLoading).toBe(false);
  });

  test("signUp failure: returns error result without navigating", async () => {
    const actionResult = { success: false, error: "Email already registered" };
    (signUpAction as any).mockResolvedValue(actionResult);

    const { result } = renderHook(() => useAuth());

    let returned: any;
    await act(async () => {
      returned = await result.current.signUp("existing@user.com", "pass1234");
    });

    expect(returned).toEqual(actionResult);
    expect(mockPush).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // handlePostSignIn — anon work exists
  // ---------------------------------------------------------------------------

  test("creates project from anon work and navigates to it when anon messages exist", async () => {
    const anonWork = {
      messages: [{ role: "user", content: "Make a button" }],
      fileSystemData: { "/App.jsx": { type: "file", content: "..." } },
    };
    (signInAction as any).mockResolvedValue({ success: true });
    (getAnonWorkData as any).mockReturnValue(anonWork);
    (createProject as any).mockResolvedValue({ id: "anon-project-1" });

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.signIn("a@b.com", "pass1234");
    });

    expect(createProject).toHaveBeenCalledWith({
      name: expect.stringMatching(/^Design from /),
      messages: anonWork.messages,
      data: anonWork.fileSystemData,
    });
    expect(clearAnonWork).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/anon-project-1");
    // Should NOT call getProjects when anon work exists
    expect(getProjects).not.toHaveBeenCalled();
  });

  test("does not migrate anon work when messages array is empty", async () => {
    (signInAction as any).mockResolvedValue({ success: true });
    (getAnonWorkData as any).mockReturnValue({ messages: [], fileSystemData: {} });
    (getProjects as any).mockResolvedValue([{ id: "existing-p1" }]);

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.signIn("a@b.com", "pass1234");
    });

    expect(createProject).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: expect.stringMatching(/^Design from /) })
    );
    expect(mockPush).toHaveBeenCalledWith("/existing-p1");
  });

  // ---------------------------------------------------------------------------
  // handlePostSignIn — no anon work, existing projects
  // ---------------------------------------------------------------------------

  test("navigates to the most recent project when no anon work and projects exist", async () => {
    (signInAction as any).mockResolvedValue({ success: true });
    (getAnonWorkData as any).mockReturnValue(null);
    (getProjects as any).mockResolvedValue([
      { id: "recent-1" },
      { id: "older-2" },
    ]);

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.signIn("a@b.com", "pass1234");
    });

    expect(mockPush).toHaveBeenCalledWith("/recent-1");
    expect(createProject).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // handlePostSignIn — no anon work, no existing projects
  // ---------------------------------------------------------------------------

  test("creates a new project and navigates to it when no anon work and no projects", async () => {
    (signInAction as any).mockResolvedValue({ success: true });
    (getAnonWorkData as any).mockReturnValue(null);
    (getProjects as any).mockResolvedValue([]);
    (createProject as any).mockResolvedValue({ id: "brand-new" });

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.signIn("a@b.com", "pass1234");
    });

    expect(createProject).toHaveBeenCalledWith({
      name: expect.stringMatching(/^New Design #/),
      messages: [],
      data: {},
    });
    expect(mockPush).toHaveBeenCalledWith("/brand-new");
  });

  // ---------------------------------------------------------------------------
  // Error states
  // ---------------------------------------------------------------------------

  test("signIn: resets isLoading to false even when signInAction throws", async () => {
    (signInAction as any).mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useAuth());

    await expect(
      act(async () => {
        await result.current.signIn("a@b.com", "pass1234");
      })
    ).rejects.toThrow("Network error");

    expect(result.current.isLoading).toBe(false);
  });

  test("signUp: resets isLoading to false even when signUpAction throws", async () => {
    (signUpAction as any).mockRejectedValue(new Error("Server error"));

    const { result } = renderHook(() => useAuth());

    await expect(
      act(async () => {
        await result.current.signUp("a@b.com", "pass1234");
      })
    ).rejects.toThrow("Server error");

    expect(result.current.isLoading).toBe(false);
  });

  test("signIn: resets isLoading when createProject throws during post-sign-in", async () => {
    (signInAction as any).mockResolvedValue({ success: true });
    (getAnonWorkData as any).mockReturnValue({
      messages: [{ role: "user", content: "hi" }],
      fileSystemData: {},
    });
    (createProject as any).mockRejectedValue(new Error("DB error"));

    const { result } = renderHook(() => useAuth());

    await expect(
      act(async () => {
        await result.current.signIn("a@b.com", "pass1234");
      })
    ).rejects.toThrow("DB error");

    expect(result.current.isLoading).toBe(false);
  });

  test("signIn: resets isLoading when getProjects throws during post-sign-in", async () => {
    (signInAction as any).mockResolvedValue({ success: true });
    (getAnonWorkData as any).mockReturnValue(null);
    (getProjects as any).mockRejectedValue(new Error("Auth error"));

    const { result } = renderHook(() => useAuth());

    await expect(
      act(async () => {
        await result.current.signIn("a@b.com", "pass1234");
      })
    ).rejects.toThrow("Auth error");

    expect(result.current.isLoading).toBe(false);
  });
});
