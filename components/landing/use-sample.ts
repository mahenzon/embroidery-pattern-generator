"use client";

import { useEffect, useState } from "react";
import {
  optionsFor,
  samplerFor,
  type Design,
  type Sample,
} from "@/lib/landing-pattern";

export function useSample(
  design: Design,
  options: { width: number; limit: number } = optionsFor(design)
) {
  const { width, limit } = options;
  const [sample, setSample] = useState<Sample>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    samplerFor(design).then(
      (render) => {
        if (cancelled) return;
        frame = requestAnimationFrame(() => {
          try {
            setSample(render(width, limit));
            setFailed(false);
          } catch {
            setFailed(true);
          }
        });
      },
      () => {
        if (!cancelled) setFailed(true);
      }
    );
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [design, width, limit, attempt]);
  const current =
    sample?.design === design &&
    sample.pattern.width === width &&
    sample.settings.palette.numColors === limit;
  return {
    sample: sample?.design === design && !failed ? sample : undefined,
    updating: !current && !failed,
    failed,
    retry: () => {
      setFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}
