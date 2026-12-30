import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border text-sm font-medium whitespace-nowrap select-none",
    "motion-safe:transition-colors motion-safe:active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-55 aria-invalid:border-destructive",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default:
          "border-primary bg-primary text-primary-foreground shadow-sm hover:bg-primary/95 active:shadow-inner aria-pressed:shadow-inner",
        outline:
          "border-input bg-card shadow-xs hover:border-primary hover:bg-secondary hover:text-secondary-foreground active:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground",
        ghost:
          "border-transparent hover:bg-muted hover:text-foreground active:bg-secondary aria-expanded:bg-muted aria-expanded:text-foreground",
        link: "border-transparent text-primary underline-offset-4 underline hover:decoration-2",
      },
      size: {
        default: "min-h-11 px-4",
        sm: "min-h-11 px-3",
        lg: "min-h-12 px-5",
        "icon-sm": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);
