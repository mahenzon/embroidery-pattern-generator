"use client";
import { Dialog } from "@base-ui/react/dialog";
import { CircleHelp, X, Upload } from "lucide-react";
import { uploadPath } from "@/lib/app-path";
import { LanguageLink, useLanguage } from "../language";
import { Button } from "../ui/button";
import { buttonVariants } from "../ui/button-variants";

export function Help() {
  const { t } = useLanguage();
  return (
    <Dialog.Root>
      <Dialog.Trigger
        render={
          <Button
            size="sm"
            variant="ghost"
            title={t.home.how}
            aria-label={t.home.how}
            className="size-9 px-0 sm:size-auto sm:px-2"
          />
        }
      >
        <CircleHelp />
        <span className="hidden sm:inline">{t.home.how}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[min(30rem,94vw)] -translate-1/2 overflow-auto rounded-2xl bg-background p-6 shadow-lg">
          <div className="flex items-center justify-between">
            <Dialog.Title className="font-serif text-2xl font-bold">
              {t.home.how}
            </Dialog.Title>
            <Dialog.Close
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t.install.close}
                />
              }
            >
              <X />
            </Dialog.Close>
          </div>
          <ol className="my-5 list-decimal space-y-4 pl-5 marker:font-semibold marker:text-primary">
            {t.home.steps.map((step) => (
              <li key={step.title}>
                <strong>{step.title}</strong>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
          <LanguageLink href={uploadPath} className={buttonVariants()}>
            <Upload />
            {t.editor.upload}
          </LanguageLink>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
