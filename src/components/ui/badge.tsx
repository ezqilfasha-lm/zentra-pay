import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/80 dark:bg-foreground/10 dark:text-foreground dark:hover:bg-foreground/15",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive: "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
        outline: "border-foreground/15 bg-surface/60 text-foreground",
        success: "border-transparent bg-[#C9F5E6] text-[#075548] dark:bg-mint/15 dark:text-[#7FF0CB]",
        warning: "border-transparent bg-[#FFE3A8] text-[#5C3A00] dark:bg-[#FFC45C]/15 dark:text-[#FFD58A]",
        danger: "border-transparent bg-[#FFD9D4] text-[#8A1C10] dark:bg-[#FF7A6B]/15 dark:text-[#FFB3A9]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
