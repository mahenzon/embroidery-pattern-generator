import Link from "next/link";
import { Palette, Image as ImageIcon, Sliders, Download } from "lucide-react";

const steps = [
  {
    icon: ImageIcon,
    title: "Загрузите фото",
    description:
      "Выберите изображение с устройства или из каталога демо-картинок",
  },
  {
    icon: Sliders,
    title: "Настройте схему",
    description: "Выберите размер, количество цветов и каунт канвы",
  },
  {
    icon: Download,
    title: "Получите результат",
    description: "Скачайте готовую схему для вышивки в PDF или PNG",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-[calc(100vh-9rem)]">
      <section className="gradient-warm pattern-grid px-4 pb-24 pt-16 sm:pt-20">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-3xl bg-white/70 shadow-sm ring-1 ring-amber-200/50">
            <Palette className="h-9 w-9 text-amber-600" />
          </div>
          <h1 className="mb-4 text-4xl font-bold tracking-tight text-amber-950 sm:text-5xl lg:text-6xl">
            PatternCraft
          </h1>
          <p className="mx-auto mb-3 max-w-2xl text-lg text-amber-800/80 sm:text-xl">
            Превращайте любую фотографию в схему для вышивки крестиком
          </p>
          <p className="mx-auto mb-10 max-w-xl text-sm text-amber-700/60">
            Подбор цветов из палитры DMC, настраиваемый размер, предпросмотр в
            реальном времени и экспорт в PDF
          </p>
          <Link
            href="/upload"
            // shortcut: Next 16.2.2 prefetch requires server RSC URLs; restore after the export bug is fixed.
            prefetch={false}
            className="card-craft-hover inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-600 to-orange-500 px-8 py-4 text-base font-semibold text-white shadow-lg shadow-amber-200"
          >
            <ImageIcon className="h-5 w-5" />
            Загрузить изображение
          </Link>
        </div>
      </section>

      <section className="px-4 py-16 sm:py-24">
        <div className="mx-auto max-w-5xl">
          <div className="mb-12 text-center">
            <h2 className="text-2xl font-semibold tracking-tight text-amber-950 sm:text-3xl">
              Как это работает
            </h2>
            <p className="mt-2 text-sm text-amber-700/60">
              Всего три шага, чтобы получить готовую схему
            </p>
          </div>
          <div className="grid gap-6 sm:grid-cols-3">
            {steps.map((step, i) => (
              <div
                key={step.title}
                className="gradient-card-craft card-craft-hover flex flex-col items-center rounded-2xl p-8 text-center ring-1 ring-amber-200/40"
              >
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-100 to-orange-50 shadow-sm ring-1 ring-amber-200/30">
                  <step.icon className="h-6 w-6 text-amber-600" />
                </div>
                <div className="mb-1 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-600 text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <h3 className="text-base font-medium text-amber-900">
                    {step.title}
                  </h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-amber-700/70">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
