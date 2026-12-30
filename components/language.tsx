"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import { homePath } from "@/lib/app-path";
import { Button } from "@/components/ui/button";
import {
  browserLocale,
  languageOverride,
  type Locale,
} from "@/lib/i18n/locale";
import { en } from "@/lib/i18n/en";
import { ru } from "@/lib/i18n/ru";

const messages = { en, ru };

function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener("languagechange", update);
  window.addEventListener("patterncraft:language", update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener("languagechange", update);
    window.removeEventListener("patterncraft:language", update);
  };
}

function override() {
  return languageOverride(window.location.search);
}

function detectLanguage() {
  return browserLocale([navigator.language, ...(navigator.languages ?? [])]);
}

const LanguageContext = createContext<{
  locale: Locale;
  manual: Locale | null;
}>({
  locale: "en",
  manual: null,
});

// The offline export serves the same English HTML to every browser. Read
// browser preferences after hydration, without remounting the active editor.
export function LanguageProvider({ children }: { children: ReactNode }) {
  const manual = useSyncExternalStore(subscribe, override, () => null);
  const detected = useSyncExternalStore(
    subscribe,
    detectLanguage,
    () => "en" as const
  );
  const locale = manual ?? detected;
  const manifest =
    locale === "ru" ? "manifest.ru.webmanifest" : "manifest.webmanifest";

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <LanguageContext value={{ locale, manual }}>
      <meta name="description" content={messages[locale].description} />
      <link rel="manifest" href={homePath + manifest} />
      {children}
    </LanguageContext>
  );
}

export function useLanguage() {
  const { locale } = useContext(LanguageContext);
  return { locale, t: messages[locale] };
}

// Sonner can outlive the action that created a toast. Resolve the message
// where it's displayed so it also updates during an upload or export.
type Message = (t: typeof en) => string;

function LocalizedText({ text }: { text: Message }) {
  return text(useLanguage().t);
}

export function toastMessage(text: Message) {
  return <LocalizedText text={text} />;
}

function chooseLanguage(locale: Locale) {
  const url = new URL(window.location.href);
  url.searchParams.set("lang", locale);
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event("patterncraft:language"));
}

// Home and the editor are separate cached documents. Only carry an explicit
// choice across navigations so automatic detection stays automatic.
export function LanguageLink({
  href,
  ...props
}: ComponentProps<"a"> & { href: string }) {
  const { manual: language } = useContext(LanguageContext);
  const suffix = language
    ? `${href.includes("?") ? "&" : "?"}lang=${language}`
    : "";
  return <a href={href + suffix} {...props} />;
}

export function LanguageSwitch() {
  const { locale, t } = useLanguage();
  return (
    <div
      role="group"
      aria-label={t.language}
      className="flex items-center rounded-xl bg-muted p-0.5"
    >
      {(["en", "ru"] as const).map((code) => {
        const name = code === "en" ? "English" : "Русский";
        return (
          <Button
            key={code}
            lang={code}
            aria-label={name}
            title={name}
            aria-pressed={locale === code}
            variant="ghost"
            size="sm"
            className="min-h-9 min-w-9 px-2 text-xs font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm"
            onClick={() => chooseLanguage(code)}
          >
            {code.toUpperCase()}
          </Button>
        );
      })}
    </div>
  );
}

export function ColorCredit() {
  return useLanguage().t.credit;
}

export function SourceLabel() {
  return useLanguage().t.sourceCode;
}
