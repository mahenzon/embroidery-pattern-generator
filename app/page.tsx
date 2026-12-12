import Link from "next/link";
import {
  ArrowRight,
  Download,
  Images,
  LockKeyhole,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { PatternComparison } from "@/components/pattern-comparison";
import { buttonVariants } from "@/components/ui/button-variants";

const steps = [
  {
    icon: Images,
    title: "Выберите рисунок",
    text: "Загрузите фото или откройте один из десяти примеров. Оставьте весь кадр или обрежьте его.",
  },
  {
    icon: SlidersHorizontal,
    title: "Настройте схему",
    text: "Задайте ширину в крестиках, выберите канву и проверьте размер вышивки в сантиметрах.",
  },
  {
    icon: Download,
    title: "Подготовьте нитки",
    text: "Проверьте цвета DMC и время работы. Скачайте схему в формате PDF, PNG, SAGA или Paradise.",
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <section className="grid items-center gap-9 py-9 sm:py-14 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:py-20">
        <div className="max-w-xl">
          <h1 className="font-serif text-[clamp(2.5rem,5vw,4.35rem)] leading-[1.05] tracking-[-0.035em] text-balance">
            Схема для вышивки <em className="text-primary">из вашего фото</em>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
            Превратите рисунок в схему для вышивки крестиком. PatternCraft
            подберёт нитки DMC и посчитает крестики каждого цвета.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/upload"
              prefetch={false}
              className={buttonVariants({ size: "lg", className: "gap-2" })}
            >
              <Upload data-icon="inline-start" />
              Загрузить изображение
            </Link>
            <Link
              href="/upload?tab=demo"
              prefetch={false}
              className={buttonVariants({
                size: "lg",
                variant: "outline",
                className: "gap-2",
              })}
            >
              Попробовать пример
              <ArrowRight data-icon="inline-end" />
            </Link>
          </div>
          <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <LockKeyhole className="size-4 shrink-0" />
            Фото остаётся в вашем браузере
          </p>
        </div>
        <PatternComparison />
      </section>
      <section className="border-t border-dashed py-9 sm:py-12">
        <h2 className="mb-6 font-serif text-3xl tracking-tight">
          Как это работает
        </h2>
        <ol className="grid gap-7 md:grid-cols-3 md:gap-10">
          {steps.map(({ title, text, icon: Icon }) => (
            <li key={title}>
              <div className="flex items-center gap-3">
                <Icon className="size-5 text-primary" />
                <h3 className="font-semibold">{title}</h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {text}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
