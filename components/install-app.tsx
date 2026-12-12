"use client";

import { Dialog } from "@base-ui/react/dialog";
import { CloudCheck, CloudOff, Download, Loader2, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { homePath } from "@/lib/app-path";

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

const workerName =
  process.env.NODE_ENV === "development" ? "dev-sw.js" : "sw.js";

const messages = {
  preparing: "Сохраняем приложение для работы без сети…",
  ready: "Готово к работе без сети",
  failed:
    "Не удалось сохранить приложение. Проверьте соединение и свободное место.",
  unsupported:
    "Для работы без сети откройте сайт по HTTPS в обычном окне браузера.",
};

type Status = keyof typeof messages;

function useOfflineStatus() {
  const [status, setStatus] = useState<Status>("preparing");
  const [attempt, setAttempt] = useState(0);
  const [update, setUpdate] = useState(false);

  useEffect(() => {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const scope = new URL(homePath, location.origin).href;

    async function prepare() {
      if (!window.isSecureContext || !("serviceWorker" in navigator)) {
        setStatus("unsupported");
        return;
      }
      setStatus("preparing");
      const workers = navigator.serviceWorker;
      const current = await workers.getRegistration(scope);
      // A development fallback page is production HTML served by dev-sw.js.
      const script =
        workers.controller?.scriptURL === scope + "dev-sw.js"
          ? workers.controller.scriptURL
          : scope + workerName;
      if (signal.aborted) return;
      // Registration can fail offline even though the installed copy is fine.
      const installed =
        current?.scope === scope && current.active?.scriptURL === script;
      if (installed) {
        setStatus("ready");
        if (!navigator.onLine) return;
      }
      const registration = await workers
        .register(script, { scope, updateViaCache: "none" })
        .catch((error) => {
          if (installed) return current;
          throw error;
        });
      if (signal.aborted) return;
      function watch() {
        const candidate = registration.installing;
        function sync() {
          if (signal.aborted) return;
          if (registration.active?.scriptURL === script) {
            setStatus("ready");
            setUpdate(!!registration.waiting);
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
        if (!signal.aborted && ready.active?.scriptURL === script)
          setStatus("ready");
      });
    }

    void prepare().catch(() => {
      if (!signal.aborted) setStatus("failed");
    });
    return () => lifetime.abort();
  }, [attempt]);

  return { status, update, retry: () => setAttempt((n) => n + 1) };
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
        render={<Button className="ml-auto" variant="ghost" size="sm" />}
      >
        <StatusIcon
          aria-hidden
          className={status === "preparing" ? "animate-spin" : undefined}
        />
        {offline ? "Без сети" : installed ? "Приложение" : "Установить"}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[min(26rem,92vw)] -translate-1/2 flex-col gap-4 overflow-auto rounded-2xl bg-card p-5 text-sm shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="text-lg font-semibold">
              {installed ? "Работа без сети" : "Установить PatternCraft"}
            </Dialog.Title>
            <Dialog.Close
              render={
                <Button variant="ghost" size="icon-sm" aria-label="Закрыть" />
              }
            >
              <X />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-muted-foreground">
            Редактор, все примеры, палитра DMC и четыре формата скачивания
            доступны без интернета после первой загрузки.
          </Dialog.Description>
          <div
            className="flex items-center gap-2 rounded-xl bg-muted p-3"
            role="status"
          >
            <StatusIcon aria-hidden className="size-5 shrink-0" />
            {messages[status]}
          </div>
          {status === "failed" && (
            <Button variant="outline" onClick={retry}>
              Повторить загрузку
            </Button>
          )}
          {update && (
            <p>
              Доступно обновление. Скачайте схему и закройте все окна
              PatternCraft. Новая версия откроется при следующем запуске.
            </p>
          )}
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
                <Download /> Установить приложение
              </Button>
            ) : platform === "apple" ? (
              <p>
                Откройте сайт в Safari. Нажмите «Поделиться» → «На экран
                „Домой“» → «Добавить». Первый раз откройте приложение с экрана
                «Домой» при подключении к сети.
              </p>
            ) : (
              <p>
                В меню браузера выберите «Установить приложение» или «Добавить
                на главный экран». Если такого пункта нет, используйте сайт в
                этом браузере.
              </p>
            ))}
          <p className="text-xs text-muted-foreground">
            Фотографии остаются на устройстве. Скачайте готовую схему перед
            закрытием приложения.
          </p>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
