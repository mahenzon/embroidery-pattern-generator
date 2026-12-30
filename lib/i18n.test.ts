import assert from "node:assert/strict";
import test from "node:test";
import { browserLocale, formatSize, languageOverride } from "./i18n/locale";
import { en } from "./i18n/en";
import { ru } from "./i18n/ru";
import { pdfMessages } from "./i18n/pdf";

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
});
