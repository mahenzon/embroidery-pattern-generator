// Keep the worker independent of the UI dictionaries.
const en = {
  overview: "Pattern overview",
  partial: (first: number, end: number, total: number) =>
    `This file contains sections ${first}–${end} of ${total}`,
  open: "Select a section of the pattern to see it in detail",
  threads: "Threads and symbols",
  section: (index: number, total: number) => `Section ${index} of ${total}`,
  rows: "Rows",
  columns: "columns",
  overlap: (count: number) =>
    `The gray area overlaps by ${count} cells. Stitch it only once.`,
  grid: "Bold lines and coordinates mark every tenth stitch",
  sheet: "Sheet",
  back: "Back to overview",
  legend: "DMC colors and symbols",
  pattern: "Pattern",
  size: (count: number) => `Size on ${count} ct fabric`,
  colors: "DMC colors",
  total: "Total stitches",
  speed: (speed: number) =>
    `Stitching speed: ${speed} ${speed === 1 ? "stitch" : "stitches"} per hour`,
  time: "Estimated time",
  symbol: "Symbol",
  color: "Color",
  count: "Stitches",
  name: "Name",
};
const ru: typeof en = {
  overview: "Обзор схемы",
  partial: (first, end, total) =>
    `В этом файле фрагменты ${first}–${end} из ${total}`,
  open: "Нажмите на участок схемы, чтобы открыть его крупно",
  threads: "Нитки и символы",
  section: (index, total) => `Фрагмент ${index} из ${total}`,
  rows: "Строки",
  columns: "столбцы",
  overlap: (count) =>
    `Серая зона — нахлёст ${count} клеток. Не вышивайте её повторно.`,
  grid: "Жирные линии и координаты отмечают каждый 10-й крестик",
  sheet: "Лист",
  back: "К обзору",
  legend: "Символы и цвета DMC",
  pattern: "Схема",
  size: (count) => `Размер на канве ${count}-го каунта`,
  colors: "Количество цветов DMC",
  total: "Всего крестиков",
  speed: (speed) => `Скорость вышивки: ${speed} кр./час`,
  time: "Оценка времени",
  symbol: "Символ",
  color: "Цвет",
  count: "Крестики",
  name: "Название",
};
export const pdfMessages = { en, ru };
