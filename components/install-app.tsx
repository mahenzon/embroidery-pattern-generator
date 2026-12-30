"use client";

import { useLanguage } from "./language";

import { Dialog } from "@base-ui/react/dialog";
import { CloudCheck, CloudOff, Download, Loader2, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useOfflineStatus } from "./use-offline-status";

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

function subscribeToBrowser(update: () => void) {
  const controller = new AbortController();
  const { signal } = controller;
  window.addEventListener("online", update, { signal });
  window.addEventListener("offline", update, { signal });
  window
    .matchMedia("(display-mode: standalone)")
    .addEventListener("change", update, { signal });
  return () => controller.abort();
}

function device() {
  if (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && navigator.standalone === true)
  )
    return "installed";
  if (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  )
    return "apple";
  return "browser";
}

export function InstallApp() {
  const { t } = useLanguage();
  const { status, update, retry } = useOfflineStatus();
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [justInstalled, setJustInstalled] = useState(false);
  const platform = useSyncExternalStore(
    subscribeToBrowser,
    device,
    () => "browser"
  );
  const offline = useSyncExternalStore(
    subscribeToBrowser,
    () => !navigator.onLine,
    () => false
  );
  const installed = justInstalled || platform === "installed";

  useEffect(() => {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    window.addEventListener(
      "beforeinstallprompt",
      (event) => {
        event.preventDefault();
        setPrompt(event as InstallPrompt);
      },
      { signal }
    );
    window.addEventListener(
      "appinstalled",
      () => {
        setPrompt(null);
        setJustInstalled(true);
      },
      { signal }
    );
    return () => lifetime.abort();
  }, []);

  const available = status === "ready";
  const StatusIcon =
    status === "preparing" ? Loader2 : available ? CloudCheck : CloudOff;
  return (
    <Dialog.Root>
      <Dialog.Trigger
        render={
          <Button
            className="max-[439px]:size-10 max-[439px]:px-0"
            variant="ghost"
            size="sm"
          />
        }
      >
        <StatusIcon
          aria-hidden
          className={status === "preparing" ? "animate-spin" : undefined}
        />
        <span className="max-[439px]:sr-only">
          {offline
            ? t.install.offline
            : installed
              ? t.install.app
              : t.install.install}
        </span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[min(26rem,92vw)] -translate-1/2 flex-col gap-4 overflow-auto rounded-2xl bg-card p-5 text-sm shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="text-lg font-semibold">
              {installed ? t.install.offlineTitle : t.install.title}
            </Dialog.Title>
            <Dialog.Close
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.install.close}
                />
              }
            >
              <X />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-muted-foreground">
            {t.install.description}
          </Dialog.Description>
          <div
            className="flex items-center gap-2 rounded-xl bg-muted p-3"
            role="status"
          >
            <StatusIcon aria-hidden className="size-5 shrink-0" />
            {t.install.status[status]}
          </div>
          {status === "failed" && (
            <Button variant="outline" onClick={retry}>
              {t.install.retry}
            </Button>
          )}
          {update && <p>{t.install.update}</p>}
          {!installed &&
            available &&
            (prompt ? (
              <Button
                onClick={async () => {
                  setPrompt(null);
                  try {
                    const result = await prompt.prompt();
                    if (result?.outcome === "accepted") setJustInstalled(true);
                  } catch {
                    // Older browsers also offer installation from their menu.
                  }
                }}
              >
                <Download /> {t.install.action}
              </Button>
            ) : platform === "apple" ? (
              <p>{t.install.apple}</p>
            ) : (
              <p>{t.install.browser}</p>
            ))}
          <p className="text-xs text-muted-foreground">{t.install.privacy}</p>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
