export interface DemoImage {
  id: string;
  title: string;
  category: "landscape" | "insect" | "tech";
  url: string;
}

export const demoImages: DemoImage[] = [
  {
    id: "mountain-lake",
    title: "Горное озеро",
    category: "landscape",
    url: "https://picsum.photos/seed/mountain-lake/800/600",
  },
  {
    id: "sunset-forest",
    title: "Закат в лесу",
    category: "landscape",
    url: "https://picsum.photos/seed/sunset-forest/800/600",
  },
  {
    id: "autumn-path",
    title: "Осенняя аллея",
    category: "landscape",
    url: "https://picsum.photos/seed/autumn-path/800/600",
  },
  {
    id: "field-flowers",
    title: "Поле цветов",
    category: "landscape",
    url: "https://picsum.photos/seed/field-flowers/800/600",
  },
  {
    id: "butterfly",
    title: "Бабочка на цветке",
    category: "insect",
    url: "https://picsum.photos/seed/butterfly-macro/800/600",
  },
  {
    id: "dragonfly",
    title: "Стрекоза",
    category: "insect",
    url: "https://picsum.photos/seed/dragonfly-close/800/600",
  },
  {
    id: "ladybug",
    title: "Божья коровка",
    category: "insect",
    url: "https://picsum.photos/seed/ladybug-leaf/800/600",
  },
  {
    id: "circuit-board",
    title: "Микросхема",
    category: "tech",
    url: "https://picsum.photos/seed/circuit-board/800/600",
  },
  {
    id: "city-night",
    title: "Ночной город",
    category: "tech",
    url: "https://picsum.photos/seed/city-night/800/600",
  },
  {
    id: "robot",
    title: "Робот",
    category: "tech",
    url: "https://picsum.photos/seed/robot-art/800/600",
  },
];

export function getDemoImageById(id: string): DemoImage | undefined {
  return demoImages.find((img) => img.id === id);
}
