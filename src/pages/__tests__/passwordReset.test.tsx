import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { createMockAuthContext } from "@/test-utils/mockAuth";

const mocks = vi.hoisted(() => ({ resetPasswordForEmail: vi.fn(), updateUser: vi.fn(), useAuth: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { resetPasswordForEmail: mocks.resetPasswordForEmail, updateUser: mocks.updateUser } },
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: mocks.useAuth }));

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Sign-in page</p>} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/" element={<ProtectedRoute><p>Dashboard</p></ProtectedRoute>} />
      </Routes>
    </MemoryRouter>,
  );

const signIn = (overrides = {}) => {
  const auth = createMockAuthContext(overrides);
  mocks.useAuth.mockReturnValue(auth);
  return auth;
};

beforeEach(() => {
  mocks.resetPasswordForEmail.mockReset().mockResolvedValue({ error: null });
  mocks.updateUser.mockReset().mockResolvedValue({ error: null });
});

describe("ForgotPassword", () => {
  const request = () => {
    open("/forgot-password");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nurse@clinic.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
  };

  it("asks for a link that returns to the reset page", async () => {
    request();
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith("nurse@clinic.com", {
      redirectTo: `${window.location.origin}/reset-password`,
    });
  });

  it("does not reveal whether an address has an account", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.resetPasswordForEmail.mockResolvedValue({ error: { status: 400, message: "User not found" } });
    request();
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(screen.queryByText(/not found/)).not.toBeInTheDocument();
  });

  it("explains when too many links were requested", async () => {
    mocks.resetPasswordForEmail.mockResolvedValue({ error: { status: 429, message: "rate limit" } });
    request();
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests");
  });
});

describe("ResetPassword", () => {
  const save = (next: string, confirm = next) => {
    open("/reset-password");
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
    fireEvent.change(screen.getByLabelText("Repeat new password"), { target: { value: confirm } });
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));
  };

  it("saves the password, signs out and returns to sign in", async () => {
    const auth = signIn({ passwordRecovery: true });
    save("new-password");
    expect(await screen.findByText("Sign-in page")).toBeInTheDocument();
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "new-password" });
    expect(auth.signOut).toHaveBeenCalled();
  });

  it("rejects passwords that do not match", async () => {
    signIn({ passwordRecovery: true });
    save("new-password", "other-password");
    expect(await screen.findByRole("alert")).toHaveTextContent("do not match");
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["a signed-in user without an emailed link", {}],
    ["an expired link", { user: null }],
  ])("refuses %s", (_case, overrides) => {
    signIn(overrides);
    open("/reset-password");
    expect(screen.getByRole("link", { name: "Get a new link" })).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("sends anyone who opened an emailed link to the reset page first", () => {
    signIn({ passwordRecovery: true });
    open("/");
    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
    expect(screen.getByText("Set a new password")).toBeInTheDocument();
  });
});
