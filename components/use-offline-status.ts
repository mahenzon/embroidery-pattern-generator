"use client";

import { useEffect, useState } from "react";
import { homePath } from "@/lib/app-path";

const workerName =
  process.env.NODE_ENV === "development" ? "dev-sw.js" : "sw.js";

type Status = "preparing" | "ready" | "failed" | "unsupported";

// A registration can survive eviction of the actual offline files. Ask
// the worker that serves this document to check (and repair) its own cache.
function verifyFiles(worker: ServiceWorker, signal: AbortSignal) {
  return new Promise<boolean>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timeout = setTimeout(fail, 30000);
    function finish(ready: boolean) {
      clearTimeout(timeout);
      signal.removeEventListener("abort", fail);
      port1.close();
      resolve(ready);
    }
    function fail() {
      finish(false);
    }
    signal.addEventListener("abort", fail, { once: true });
    port1.onmessage = (event) => finish(event.data === true);
    port1.onmessageerror = fail;
    try {
      worker.postMessage("verify-offline", [port2]);
    } catch {
      fail();
    }
  });
}

export function useOfflineStatus() {
  const [status, setStatus] = useState<Status>("preparing");
  const [attempt, setAttempt] = useState(0);
  const [update, setUpdate] = useState(false);

  useEffect(() => {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const scope = new URL(homePath, location.origin).href;
    let checked: ServiceWorker | null = null;

    function verify(active: ServiceWorker) {
      if (checked === active || signal.aborted) return;
      checked = active;
      void verifyFiles(active, signal).then((ready) => {
        if (!signal.aborted && checked === active)
          setStatus(ready ? "ready" : "failed");
      });
    }

    async function prepare() {
      if (!window.isSecureContext || !("serviceWorker" in navigator)) {
        setStatus("unsupported");
        return;
      }
      setStatus("preparing");
      const workers = navigator.serviceWorker;
      const current = await workers.getRegistration(scope);
      if (signal.aborted) return;
      // The local snapshot serves production HTML from dev-sw.js.
      const script =
        workers.controller?.scriptURL === scope + "dev-sw.js"
          ? workers.controller.scriptURL
          : scope + workerName;
      const installed =
        current?.scope === scope && current.active?.scriptURL === script;
      if (installed) {
        verify(current.active!);
        setUpdate(!!current.waiting);
        if (!navigator.onLine) return;
      }
      const registration = await workers
        .register(script, { scope, updateViaCache: "none" })
        .catch((error) => {
          // A failed update must not disable a working offline copy.
          if (installed) return current;
          throw error;
        });
      if (signal.aborted) return;
      function watch() {
        const candidate = registration.installing;
        function sync() {
          if (signal.aborted) return;
          setUpdate(!!registration.waiting);
          if (registration.active?.scriptURL === script) {
            verify(registration.active);
          } else if (candidate?.state === "redundant") {
            setStatus("failed");
          }
        }
        candidate?.addEventListener("statechange", sync, { signal });
        sync();
      }
      registration.addEventListener("updatefound", watch, { signal });
      watch();
      void workers.ready.then((ready) => {
        if (ready.scope === scope && ready.active?.scriptURL === script)
          verify(ready.active);
      });
    }

    void prepare().catch(() => {
      if (!signal.aborted) setStatus("failed");
    });
    return () => lifetime.abort();
  }, [attempt]);

  return { status, update, retry: () => setAttempt((n) => n + 1) };
}
