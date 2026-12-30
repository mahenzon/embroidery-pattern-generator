import { ArrowRight, LockKeyhole, Upload, X } from "lucide-react";
import { PatternComparison } from "@/components/pattern-comparison";
import { buttonVariants } from "@/components/ui/button-variants";
import { uploadPath } from "@/lib/app-path";
import { cn } from "@/lib/utils";

const actionClasses = "max-w-full px-4 py-2 text-center whitespace-normal";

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
      <section className="mx-auto grid max-w-xl items-center gap-8 py-8 sm:py-12 lg:max-w-none lg:grid-cols-[1fr_1.06fr] lg:gap-10 lg:py-14 xl:gap-14 xl:py-16">
        <div className="min-w-0">
          <h1 className="font-serif text-[clamp(2rem,10vw,3.625rem)] leading-[1.05] font-bold tracking-[-0.04em] lg:text-[min(4.85vw,3.625rem)]">
            Схема вышивки <em className="block text-primary">из вашего фото</em>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
            Превратите фото в схему для вышивки крестиком. PatternCraft подберёт
            нитки DMC и подсчитает крестики каждого цвета.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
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
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground sm:justify-start">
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
        <ol className="grid gap-6 md:grid-cols-3 md:gap-8">
          {steps.map(({ title, text }, index) => (
            <li key={title} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="font-serif text-2xl leading-6 font-bold text-primary tabular-nums"
              >
                0{index + 1}
              </span>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-pretty text-muted-foreground">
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
