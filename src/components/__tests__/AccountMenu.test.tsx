import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import { AccountMenu } from "@/components/AccountMenu";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", email: "staff@example.com" } }) }));

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
});

it("lets a user switch to dark mode from the account menu", async () => {
  render(
    <ThemeProvider attribute="class" storageKey="zentrapay-theme">
      <AccountMenu />
    </ThemeProvider>,
  );
  fireEvent.keyDown(screen.getByRole("button", { name: "My account" }), { key: "Enter" });

  expect(screen.getAllByRole("menuitemradio").map((option) => option.textContent)).toEqual(["Light", "Dark", "System"]);
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Dark" }));
  await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
});
