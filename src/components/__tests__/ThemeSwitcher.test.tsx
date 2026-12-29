import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

function renderSwitcher(systemIsDark = false) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({ matches: systemIsDark, media: query, addListener: () => {}, removeListener: () => {} }) as unknown as MediaQueryList,
  );
  render(
    <ThemeProvider attribute="class" storageKey="zentrapay-theme">
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <ThemeSwitcher />
        </DropdownMenuContent>
      </DropdownMenu>
    </ThemeProvider>,
  );
}

const option = (name: string) => screen.getByRole("menuitemradio", { name });

describe("ThemeSwitcher", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("follows the device until a theme is chosen", async () => {
    renderSwitcher(true);
    expect(option("System")).toBeChecked();
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
  });

  it("applies and remembers the chosen theme, and keeps the menu open", async () => {
    renderSwitcher();
    option("Dark").click();
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    expect(localStorage.getItem("zentrapay-theme")).toBe("dark");
    expect(option("Dark")).toBeChecked();

    option("Light").click();
    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));
    expect(localStorage.getItem("zentrapay-theme")).toBe("light");
  });
});
