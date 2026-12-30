import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-base shadow-xs placeholder:text-muted-foreground motion-safe:transition-colors",
          "file:border-0 file:bg-transparent file:text-sm file:font-medium",
          "enabled:hover:border-primary focus-visible:border-ring aria-invalid:border-destructive aria-invalid:bg-destructive/5 aria-invalid:enabled:hover:border-destructive disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
