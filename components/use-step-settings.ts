"use client";

import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { readSession, writeSession } from "@/lib/pattern-state";

// Keep valid edits in the tab even when browser navigation bypasses the
// editor buttons. An incomplete edit must not replace the last usable value.
export function useStepSettings(
  key: string,
  settings: object | undefined,
  errorMessage: string
) {
  const value = JSON.stringify(settings);
  const save = useCallback(() => {
    if (value === undefined) return false;
    try {
      if (readSession(key) !== value) writeSession({ [key]: value });
      return true;
    } catch {
      toast.error(errorMessage, { id: key });
      return false;
    }
  }, [key, value, errorMessage]);

  useEffect(() => {
    save();
  }, [save]);
  // Next must still check that the settings are available to the next step.
  return save;
}
