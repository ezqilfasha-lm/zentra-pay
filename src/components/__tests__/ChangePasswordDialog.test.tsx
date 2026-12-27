import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountMenu } from "@/components/AccountMenu";

const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), updateUser: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", email: "staff@example.com" } }) }));

function submit(current: string, next: string, confirm = next) {
  render(<AccountMenu />);
  fireEvent.keyDown(screen.getByRole("button", { name: "My account" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name: "Change Password" }));
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: current } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
  fireEvent.change(screen.getByLabelText("Repeat new password"), { target: { value: confirm } });
  fireEvent.click(screen.getByRole("button", { name: "Save Password" }));
}

describe("ChangePasswordDialog", () => {
  beforeEach(() => {
    auth.signInWithPassword.mockReset().mockResolvedValue({ error: null });
    auth.updateUser.mockReset().mockResolvedValue({ error: null });
  });

  it("checks the current password, saves the new one and closes", async () => {
    submit("old-password", "new-password");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "staff@example.com", password: "old-password" });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "new-password" });
  });

  it("does not save when the current password is wrong", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", message: "Invalid login credentials" } });
    submit("wrong-password", "new-password");
    expect(await screen.findByRole("alert")).toHaveTextContent("Your current password is incorrect");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("shows why the server rejected the new password", async () => {
    auth.updateUser.mockResolvedValue({ error: { message: "Password is too weak" } });
    submit("old-password", "new-password");
    expect(await screen.findByRole("alert")).toHaveTextContent("Password is too weak");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("recovers when the network fails", async () => {
    auth.signInWithPassword.mockRejectedValue(new Error("offline"));
    submit("old-password", "new-password");
    expect(await screen.findByRole("alert")).toHaveTextContent("Please try again");
    expect(screen.getByRole("button", { name: "Save Password" })).toBeEnabled();
  });

  it.each([
    ["missing current password", "", "new-password", "new-password", "fill in all three"],
    ["short password", "old-password", "short", "short", "at least 8"],
    ["mismatch", "old-password", "new-password", "new-passw0rd", "do not match"],
    ["unchanged password", "old-password", "old-password", "old-password", "different"],
  ])("rejects %s without contacting the server", async (_case, current, next, confirm, message) => {
    submit(current, next, confirm);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
});
