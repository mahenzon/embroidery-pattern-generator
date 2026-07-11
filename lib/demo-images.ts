export interface DemoImage {
  id: string;
  title: string;
  category: "simple" | "landscape" | "insect" | "tech";
  url: string;
}

export const demoImages: DemoImage[] = [
  {
    id: "apple",
    title: "Яблоко",
    category: "simple",
    url: "/demo/apple.svg",
  },
  {
    id: "heart",
    title: "Сердечко",
    category: "simple",
    url: "/demo/heart.svg",
  },
  {
    id: "mushroom",
    title: "Гриб",
    category: "simple",
    url: "/demo/mushroom.svg",
  },
  {
    id: "fish",
    title: "Рыбка",
    category: "simple",
    url: "/demo/fish.svg",
  },
  {
    id: "mountain-lake",
    title: "Горное озеро",
    category: "landscape",
    url: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&h=600&fit=crop&q=80",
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
    id: "botanical-pattern",
    title: "Ботанический узор",
    category: "landscape",
    url: "https://images.unsplash.com/photo-1518531933037-91b7d6e9b1f2?w=800&h=600&fit=crop&q=80",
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
