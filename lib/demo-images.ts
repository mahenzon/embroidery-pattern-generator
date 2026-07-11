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
    url: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "sunset-forest",
    title: "Закат в лесу",
    category: "landscape",
    url: "https://images.unsplash.com/photo-1511497584788-876760111969?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "autumn-path",
    title: "Осенняя аллея",
    category: "landscape",
    url: "https://images.unsplash.com/photo-1503437313881-503a912b02a1?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "field-flowers",
    title: "Поле цветов",
    category: "landscape",
    url: "https://images.unsplash.com/photo-1490750967868-88aa4f44baee?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "butterfly",
    title: "Бабочка на цветке",
    category: "insect",
    url: "https://images.unsplash.com/photo-1555353540-64580b51c258?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "dragonfly",
    title: "Стрекоза",
    category: "insect",
    url: "https://images.unsplash.com/photo-1571137441495-9c68d2a2ccf8?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "ladybug",
    title: "Божья коровка",
    category: "insect",
    url: "https://images.unsplash.com/photo-1592833159158-eb71f4e74e3a?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "circuit-board",
    title: "Микросхема",
    category: "tech",
    url: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "city-night",
    title: "Ночной город",
    category: "tech",
    url: "https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?w=800&h=600&fit=crop&q=80",
  },
  {
    id: "robot",
    title: "Робот",
    category: "tech",
    url: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&h=600&fit=crop&q=80",
  },
];

export function getDemoImageById(id: string): DemoImage | undefined {
  return demoImages.find((img) => img.id === id);
}
