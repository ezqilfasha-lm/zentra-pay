import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
} from "@/components/ui/dropdown-menu";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <>
      <DropdownMenuLabel className="pb-1 text-xs font-medium text-muted-foreground">Appearance</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={theme}
        onValueChange={setTheme}
        aria-label="Appearance"
        className="mx-1 mb-1 grid grid-cols-3 gap-1 rounded-xl bg-foreground/[0.06] p-1"
      >
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <DropdownMenuPrimitive.RadioItem
            key={value}
            value={value}
            onSelect={(event) => event.preventDefault()}
            className="flex cursor-pointer select-none flex-col items-center gap-1 rounded-lg py-2 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:bg-card data-[state=checked]:text-foreground data-[state=checked]:shadow-sm dark:data-[state=checked]:bg-surface"
          >
            <Icon className="h-4 w-4" />
            {label}
          </DropdownMenuPrimitive.RadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}
