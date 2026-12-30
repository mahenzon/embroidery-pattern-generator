import assert from "node:assert/strict";
import test from "node:test";
import {
  browserLocale,
  formatGrid,
  formatSize,
  languageOverride,
} from "./i18n/locale";
import { en } from "./i18n/en";
import { ru } from "./i18n/ru";
import { pdfMessages } from "./i18n/pdf";
import { threadName, threadTitle } from "./i18n/thread-names";
import { DMC_COLORS } from "./dmc-colors";
import { exampleTitle, demoImages } from "./demo-images";
import { CANVAS_COLORS } from "./fabric";

test("English and Russian have matching, translated labels including lists and templates", () => {
  function checkPair(english: unknown, russian: unknown, path: string) {
    if (english && typeof english === "object") {
      assert.ok(russian && typeof russian === "object", path);
      assert.deepEqual(
        Object.keys(english).sort(),
        Object.keys(russian).sort(),
        path
      );
      for (const [key, value] of Object.entries(english)) {
        checkPair(value, Reflect.get(russian, key), `${path}.${key}`);
      }
      return;
    }

    // Numeric placeholders keep the language check independent of user input.
    const sample = (value: unknown) =>
      typeof value === "function" ? value(1, 2, 3) : value;
    const original = sample(english);
    const translated = sample(russian);
    assert.match(original, /[a-z]/i, path);
    assert.doesNotMatch(original, /\p{Script=Cyrillic}/u, path);
    assert.match(translated, /\p{Script=Cyrillic}/u, path);
  }

  checkPair(en, ru, "editor");
  checkPair(pdfMessages.en, pdfMessages.ru, "pdf");
  for (const { id, title } of demoImages) checkPair(title.en, title.ru, id);
  for (const { label } of CANVAS_COLORS)
    checkPair(label.en, label.ru, label.en);
});

test("browser detection accepts regional language tags and falls back to English", () => {
  assert.equal(browserLocale([]), "en");
  assert.equal(browserLocale(["de-DE", "fr"]), "en");
  assert.equal(browserLocale(["ru"]), "ru");
  assert.equal(browserLocale(["RU-ru", "en"]), "ru");
  assert.equal(browserLocale(["de", "ru-KZ"]), "ru");
  assert.equal(browserLocale(["en-GB", "ru"]), "ru");
  assert.equal(browserLocale(["rue"]), "en");
});

test("only explicit supported choices override browser detection", () => {
  assert.equal(languageOverride("?tab=demo&lang=ru"), "ru");
  assert.equal(languageOverride("?lang=en&step=crop"), "en");
  assert.equal(languageOverride("?lang=de"), null);
  assert.equal(languageOverride("?lang=constructor"), null);
  assert.equal(languageOverride(""), null);
});

test("fabric measurements and stitch counts use the selected language", () => {
  assert.equal(formatSize(72, 54, 18, "en"), "10.2 × 7.6 cm");
  assert.equal(formatSize(72, 54, 18, "ru"), "10,2 × 7,6 см");
  assert.equal(en.stitches(1), "1 stitch");
  assert.equal(en.stitches(1234), "1,234 stitches");
  assert.equal(ru.stitches(11), "11 крестиков");
  assert.equal(ru.stitches(21), "21 крестик");
  assert.equal(ru.stitches(22), "22 крестика");
  assert.equal(ru.upload.colors(3), "3 цвета");
  assert.equal(ru.upload.colors(7), "7 цветов");
  assert.equal(pdfMessages.en.section(4, 6), "Section 4 of 6");
  assert.equal(pdfMessages.ru.section(4, 6), "Фрагмент 4 из 6");
  assert.equal(pdfMessages.en.speed(1), "Stitching speed: 1 stitch per hour");
  assert.equal(pdfMessages.ru.size(18), "Размер на канве 18-го каунта");
});

test("grid labels agree with the final dimension in Russian", () => {
  assert.equal(formatGrid(1, 1, "cells", "en"), "1 × 1 cell");
  assert.equal(formatGrid(72, 54, "stitches", "en"), "72 × 54 stitches");
  assert.equal(formatGrid(137, 103, "cells", "ru"), "137 × 103 клетки");
  assert.equal(formatGrid(72, 54, "stitches", "ru"), "72 × 54 крестика");
  assert.equal(formatGrid(40, 21, "cells", "ru"), "40 × 21 клетка");
  assert.equal(formatGrid(40, 11, "stitches", "ru"), "40 × 11 крестиков");
});

test("every solid DMC shade has a Russian description and its original catalog name", () => {
  for (const { number, name } of DMC_COLORS) {
    assert.equal(threadName(name, "en"), name, number);
    const translated = threadName(name, "ru");
    assert.match(translated, /\p{Script=Cyrillic}/u, number);
    assert.doesNotMatch(translated, /[a-z]/i, number);
    assert.equal(threadTitle(name, "ru"), translated + " · " + name);
  }
  assert.equal(threadName("Violet Dark", "ru"), "Фиолетовый, тёмный");
  assert.equal(
    threadName("Blue Violet Medium Light", "ru"),
    "Сине-фиолетовый, средне-светлый"
  );
});

test("landing counts, measurements and example titles follow a language change", () => {
  assert.equal(ru.home.dmcColors(1), "1 цвет DMC");
  assert.equal(ru.home.dmcColors(3), "3 цвета DMC");
  assert.equal(ru.home.dmcColors(12), "12 цветов DMC");
  assert.equal(en.home.dmcColors(1), "1 DMC color");
  assert.equal(en.home.dmcColors(20), "20 DMC colors");
  assert.equal(
    ru.home.physical(formatSize(40, 30, 14, "ru")),
    "7,3 × 5,4 см на канве 14 ct"
  );
  for (const id of [
    "cat",
    "sunset",
    "butterfly",
    "mountain-lake",
    "botanical-pattern",
  ]) {
    assert.match(
      exampleTitle(id, "ru", ru.home.designs)!,
      /\p{Script=Cyrillic}/u
    );
    assert.match(exampleTitle(id, "en", en.home.designs)!, /[a-z]/i);
  }
  assert.equal(exampleTitle(null, "ru", ru.home.designs), undefined);
});
