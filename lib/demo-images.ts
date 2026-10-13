export interface DemoImage {
  id: string;
  title: string;
  category: "mini" | "landscape" | "insect" | "tech";
  url: string;
}

const images: DemoImage[] = [
  {
    id: "simple-star",
    title: "Звезда",
    category: "mini",
    url: "/assets/demo/simple-star.svg",
  },
  {
    id: "simple-house",
    title: "Домик",
    category: "mini",
    url: "/assets/demo/simple-house.svg",
  },
  {
    id: "simple-flower",
    title: "Простой цветок",
    category: "mini",
    url: "/assets/demo/simple-flower.svg",
  },
  {
    id: "simple-kite",
    title: "Воздушный змей",
    category: "mini",
    url: "/assets/demo/simple-kite.svg",
  },
  {
    id: "mountain-lake",
    title: "Горное озеро",
    category: "landscape",
    url: "/assets/demo/mountain-lake.png",
  },
  {
    id: "butterfly",
    title: "Бабочка на цветке",
    category: "insect",
    url: "/assets/demo/butterfly-flower.png",
  },
  {
    id: "dragonfly",
    title: "Стрекоза",
    category: "insect",
    url: "/assets/demo/dragonfly-pond.png",
  },
  {
    id: "botanical-pattern",
    title: "Ботанический узор",
    category: "landscape",
    url: "/assets/demo/botanical-pattern.png",
  },
  {
    id: "city-night",
    title: "Ночной город",
    category: "tech",
    url: "/assets/demo/city-night.png",
  },
  {
    id: "robot",
    title: "Робот",
    category: "tech",
    url: "/assets/demo/friendly-robot.png",
  },
];

export const demoImages: DemoImage[] = images.map((image) => ({
  ...image,
  url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${image.url}`,
}));

export function getDemoImageById(id: string): DemoImage | undefined {
  return demoImages.find((img) => img.id === id);
}
