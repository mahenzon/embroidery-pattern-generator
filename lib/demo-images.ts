import type { Locale } from "./i18n/locale";
import { basePath } from "./app-path";

export interface DemoImage {
  id: string;
  title: Record<Locale, string>;
  category: "mini" | "landscape" | "insect" | "tech";
  url: string;
  threads: string[];
}

const images: DemoImage[] = [
  {
    id: "simple-star",
    title: { en: "Star", ru: "Звезда" },
    category: "mini",
    url: "/assets/demo/simple-star.svg",
    threads: ["725", "721"],
  },
  {
    id: "simple-house",
    title: { en: "House", ru: "Домик" },
    category: "mini",
    url: "/assets/demo/simple-house.svg",
    threads: ["820", "725", "321", "3847"],
  },
  {
    id: "simple-flower",
    title: { en: "Simple flower", ru: "Простой цветок" },
    category: "mini",
    url: "/assets/demo/simple-flower.svg",
    threads: ["3847", "350", "725"],
  },
  {
    id: "simple-kite",
    title: { en: "Kite", ru: "Воздушный змей" },
    category: "mini",
    url: "/assets/demo/simple-kite.svg",
    threads: ["820", "3847", "350", "725"],
  },
  {
    id: "mountain-lake",
    title: { en: "Mountain lake", ru: "Горное озеро" },
    category: "landscape",
    url: "/assets/demo/mountain-lake.svg",
    threads: ["3856", "721", "825", "824", "3811", "807", "820"],
  },
  {
    id: "butterfly",
    title: { en: "Butterfly on a flower", ru: "Бабочка на цветке" },
    category: "insect",
    url: "/assets/demo/butterfly-flower.svg",
    threads: ["3847", "351", "327", "350", "725", "939"],
  },
  {
    id: "dragonfly",
    title: { en: "Dragonfly", ru: "Стрекоза" },
    category: "insect",
    url: "/assets/demo/dragonfly-pond.svg",
    threads: ["744", "958", "3765", "820"],
  },
  {
    id: "botanical-pattern",
    title: { en: "Botanical pattern", ru: "Ботанический узор" },
    category: "landscape",
    url: "/assets/demo/botanical-pattern.svg",
    threads: ["501", "350", "725", "321"],
  },
  {
    id: "city-night",
    title: { en: "City at night", ru: "Ночной город" },
    category: "tech",
    url: "/assets/demo/city-night.svg",
    threads: ["31", "744", "3839", "939", "725"],
  },
  {
    id: "robot",
    title: { en: "Robot", ru: "Робот" },
    category: "tech",
    url: "/assets/demo/friendly-robot.svg",
    threads: ["820", "350", "806", "725", "3766"],
  },
];

export const demoImages: DemoImage[] = images.map((image) => ({
  ...image,
  url: `${basePath}${image.url}`,
}));

export function getDemoImageById(id: string | null): DemoImage | undefined {
  return demoImages.find((img) => img.id === id);
}

export function demoSize(demo: DemoImage) {
  return demo.category === "mini"
    ? { width: 40, height: 30 }
    : { width: 72, height: 54 };
}

// The two home samples use unrestricted photo matching. Their titles switch
// languages just like the fixed-palette examples in the editor gallery.
export function exampleTitle(
  id: string | null,
  locale: Locale,
  labels: { cat: string; sunset: string }
) {
  if (id === "cat" || id === "sunset") return labels[id];
  return getDemoImageById(id)?.title[locale];
}
