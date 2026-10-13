const SYMBOLS = [
  "■",
  "◆",
  "●",
  "★",
  "▲",
  "▼",
  "◇",
  "○",
  "♠",
  "♥",
  "♦",
  "♣",
  "☆",
  "△",
  "▽",
  "◈",
  "✦",
  "✶",
  "✩",
  "✳",
  "✴",
  "◎",
  "□",
  "▪",
  "▫",
  "▭",
  "♡",
  "♢",
  "♤",
  "♧",
  "⬜",
  "⬛",
  "▣",
  "▤",
  "▥",
  "▦",
  "▧",
  "▨",
  "▩",
  "◐",
  "◑",
  "◉",
  "◍",
  "◊",
  "❖",
  "⬤",
  "◾",
  "◗",
  "◖",
  "◔",
];

export function getPatternSymbols(
  colors: readonly { dmc: { number: string } }[]
): (string | null)[] {
  let threadIndex = 0;
  return colors.map((color) =>
    color.dmc.number === "canvas"
      ? null
      : SYMBOLS[threadIndex++ % SYMBOLS.length]
  );
}

// shortcut: bounded rasters omit tiny symbols; add viewport tiles when large previews need symbols.
export function getRenderScale(
  width: number,
  height: number,
  scale: number
): number {
  return Math.min(
    scale,
    4096 / width,
    4096 / height,
    Math.sqrt(16_000_000 / (width * height))
  );
}

export function getFitScale(
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number
): number {
  return Math.min(
    Math.max(1, viewportWidth) / width,
    Math.max(1, viewportHeight) / height,
    40
  );
}
