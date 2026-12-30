"use client";

import { FileQuestion, TriangleAlert } from "lucide-react";
import { LanguageLink, useLanguage } from "./language";
import { Button } from "./ui/button";
import { buttonVariants } from "./ui/button-variants";
import { homePath } from "@/lib/app-path";

export function PageError({ reset }: { reset?: () => void }) {
  const { t } = useLanguage();
  const Icon = reset ? TriangleAlert : FileQuestion;
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-5 px-5 py-16 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-muted">
        <Icon aria-hidden className="size-6 text-muted-foreground" />
      </span>
      <h1 className="font-serif text-3xl font-bold">
        {reset ? t.pageError : t.notFound}
      </h1>
      {reset && <Button onClick={reset}>{t.retry}</Button>}
      <LanguageLink
        href={homePath}
        className={buttonVariants({ variant: reset ? "link" : "default" })}
      >
        {t.goHome}
      </LanguageLink>
    </div>
  );
}
