import { ArrowRight, LockKeyhole, Upload, X } from "lucide-react";
import { PatternComparison } from "@/components/pattern-comparison";
import { buttonVariants } from "@/components/ui/button-variants";
import { uploadPath } from "@/lib/app-path";
import { cn } from "@/lib/utils";

const actionClasses = "min-w-0 px-3 py-2 text-center font-semibold whitespace-normal";

const steps = [
  {
    title: "Выберите рисунок",
    text: "Загрузите фото или выберите один из десяти примеров. Оставьте весь кадр или обрежьте его.",
  },
  {
    title: "Настройте размер",
    text: "Задайте ширину в крестиках и выберите канву. Вы сразу увидите размер вышивки в сантиметрах.",
  },
  {
    title: "Скачайте схему",
    text: "Проверьте палитру DMC и время работы. Сохраните схему в формате PDF, PNG, SAGA или Paradise.",
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <section className="mx-auto grid max-w-xl items-center gap-7 py-7 sm:gap-10 sm:py-12 lg:max-w-none lg:grid-cols-[1fr_1.06fr] lg:gap-9 xl:gap-12 xl:py-14">
        <div className="min-w-0">
          <h1 className="font-serif text-[clamp(1.875rem,9.25vw,3.625rem)] leading-[1.04] font-bold tracking-[-0.04em] text-balance lg:text-[min(4.65vw,3.5rem)]">
            Схема вышивки <em className="block text-primary">из вашего фото</em>
          </h1>
          <p className="mt-4 max-w-md leading-relaxed text-pretty text-muted-foreground sm:mt-5 sm:text-lg">
            Превратите фото в схему для вышивки крестиком. PatternCraft подберёт
            нитки DMC и подсчитает крестики каждого цвета.
          </p>
          <div className="mt-5 grid max-w-lg gap-2.5 sm:mt-7 sm:grid-cols-[1.08fr_1fr]">
            <a
              href={uploadPath}
              className={cn(buttonVariants({ size: "lg" }), actionClasses)}
            >
              <Upload data-icon="inline-start" />
              Загрузить изображение
            </a>
            <a
              href={`${uploadPath}?tab=demo`}
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                actionClasses
              )}
            >
              Попробовать пример
              <ArrowRight data-icon="inline-end" />
            </a>
          </div>
          <p className="mt-3 flex items-center justify-center gap-2 text-center text-sm text-balance text-muted-foreground sm:justify-start">
            <LockKeyhole className="size-4 shrink-0" />
            Фото остаётся в вашем браузере
          </p>
        </div>
        <PatternComparison />
      </section>
      <section className="pb-10 sm:pb-14">
        <div className="mb-6 flex items-center gap-4">
          <h2 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
            Как это работает
          </h2>
          <span className="flex-1 border-t border-dashed border-input/60" />
          <span aria-hidden="true" className="flex text-primary">
            {[0, 1, 2].map((stitch) => (
              <X key={stitch} className="size-3" strokeWidth={3} />
            ))}
          </span>
        </div>
        <ol className="grid gap-5 md:grid-cols-3 md:gap-7">
          {steps.map(({ title, text }, index) => (
            <li key={title} className="flex items-start gap-3 sm:gap-4">
              <span
                aria-hidden="true"
                className="font-serif text-3xl leading-7 font-bold tracking-tight text-primary tabular-nums"
              >
                0{index + 1}
              </span>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-pretty text-muted-foreground">
                  {text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
