// Run with playwright-cli run-code --filename=scripts/smoke-language.js
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const home = "http://localhost:8080/" + (snapshot ? "?snapshot=1" : "");
  const errors = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  // Scope the language emulation to a temporary page so other smoke tests
  // still run with their own browser preferences and the same offline cache.
  const tab = await page.context().newPage();
  const button = name => tab.getByRole("button", { name, exact: true });
  const locale = async code => {
    await tab.locator('html[lang="' + code + '"] header [lang="' + code + '"][aria-pressed=true]').waitFor();
    check(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal overflow");
    const manifest = await tab.locator('link[rel="manifest"]').getAttribute("href");
    check(manifest.endsWith(code === "ru" ? "/manifest.ru.webmanifest" : "/manifest.webmanifest"), "Wrong install language");
    const notifications = code === "ru" ? "Уведомления" : "Notifications";
    await tab.locator('section[aria-label^="' + notifications + '"]').waitFor({ state: "attached" });
  };
  tab.on("pageerror", error => errors.push(error.message));
  try {
    await tab.setViewportSize({ width: 320, height: 800 });
    await tab.addInitScript(() => {
      const languages = location.hash === "#fallback" ? ["de-DE"] : ["ru-RU", "en"];
      Object.defineProperty(navigator, "languages", { value: languages, configurable: true });
      Object.defineProperty(navigator, "language", { value: languages[0], configurable: true });
    });
    await tab.goto(home);
    await tab.getByLabel("Сравнить оригинал и вышивку").waitFor();
    await locale("ru");
    await tab.goto(home + "#fallback");
    await tab.reload();
    await tab.getByRole("slider", { name: /Compare the original/ }).waitFor();
    await locale("en");
    await tab.evaluate(() => {
      Object.defineProperty(navigator, "languages", { value: ["ru-RU", "en"] });
      Object.defineProperty(navigator, "language", { value: "ru-RU" });
      window.dispatchEvent(new Event("languagechange"));
    });
    await locale("ru");
    await tab.getByRole("link", { name: "Попробовать пример" }).waitFor();
    await button("English").click();
    await locale("en");
    await button("Install").click();
    await tab.getByRole("dialog", { name: "Install PatternCraft" }).waitFor();
    await button("Close").click();
    await tab.getByRole("link", { name: "Try an example" }).click();
    check(new URL(tab.url()).searchParams.get("lang") === "en", "Lost the manual choice on navigation");
    await button("Choose Robot").waitFor();
    await locale("en");
    await button("Upload").click();
    await tab.locator('input[type="file"]').setInputFiles({
      name: "broken.png", mimeType: "image/png", buffer: Buffer.from("invalid"),
    });
    const toast = tab.locator("[data-sonner-toast] [data-title]");
    await toast.filter({ hasText: "Unrecognized image format" }).waitFor();
    // Let the toast slide into place before testing the switch underneath it.
    await tab.waitForFunction(() => {
      const notice = document.querySelector("[data-sonner-toast]");
      return notice && notice.getBoundingClientRect().top >= document.querySelector("header").getBoundingClientRect().bottom;
    });
    await button("Русский").click();
    await tab.locator("#image-error").filter({ hasText: "Не удалось распознать изображение" }).waitFor();
    await toast.filter({ hasText: "Не удалось распознать изображение" }).waitFor();
    await button("English").click();
    await toast.filter({ hasText: "Unrecognized image format" }).waitFor();
    await button("Examples").click();
    await button("Cities and tech").click();
    await button("Русский").click();
    await locale("ru");
    check((await button("Город и техника").getAttribute("aria-pressed")) === "true", "Lost the selected category");
    await tab.reload();
    await button("Выбрать: Робот").click();
    await tab.getByText(/800 × 600 пикс/).waitFor();
    await button("Увеличить фото").click();
    await button("English").click();
    await locale("en");
    await tab.getByText("Robot", { exact: true }).waitFor();
    check((await tab.getByLabel("Crop zoom", { exact: true }).getAttribute("aria-valuetext")) === "110%", "Lost crop zoom");
    await button("Reset").click();
    await button("Apply").click();
    const width = tab.getByRole("textbox");
    await button("Cream").click();
    await width.fill("137");
    await button("Русский").click();
    await locale("ru");
    check((await width.inputValue()) === "137", "Lost the edited width");
    check(await button("Кремовый").getAttribute("aria-pressed") === "true", "Lost the fabric selection");
    await button("Далее").click();
    await tab.getByText("137 × 103 клетки").waitFor();
    await button("Расширенные настройки").click();
    await button("English").click();
    await locale("en");
    await tab.getByLabel("Detail threshold", { exact: true }).waitFor();
    await button("Next").click();
    await tab.getByRole("region", { name: "Scroll pattern" }).press("Enter");
    await tab.getByText("Row 52 · Column 69").waitFor();
    for (const [language, code, name] of [["English", "en", "Download PDF"], ["Русский", "ru", "Скачать PDF"]]) {
      await button(language).click();
      await locale(code);
      if (code === "ru") await tab.getByText("Ряд 52 · Столбец 69").waitFor();
      const [download] = await Promise.all([tab.waitForEvent("download"), button(name).click()]);
      const stream = await download.createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      check(Buffer.concat(chunks).toString("latin1").includes("/Lang (" + code + ")"), "Wrong PDF language");
    }
    await tab.getByRole("link", { name: "PatternCraft", exact: true }).click();
    await tab.getByRole("link", { name: "Загрузить изображение" }).waitFor();
    await locale("ru");
    if (snapshot) {
      await tab.goto("http://localhost:8080/offline-preview/404.html?lang=ru");
      await tab.getByRole("heading", { name: "Страница не найдена" }).waitFor();
      await button("English").click();
      await tab.getByRole("heading", { name: "Page not found" }).waitFor();
      const link = tab.getByRole("link", { name: "Back to home" });
      check(await link.getAttribute("href") === "/?lang=en", "Lost the language on the 404 page");
      await tab.goto("http://localhost:8080/offline-preview/open.html?snapshot=1&lang=en");
      await tab.getByRole("link", { name: "Upload an image" }).waitFor();
      await locale("en");
      check(new URL(tab.url()).searchParams.get("lang") === "en", "Offline launcher ignored the override");
    }
    check(!errors.length, errors.join("\n"));
    return "Browser detection, overrides, navigation, editor state, mobile layout and PDF languages passed";
  } finally {
    await tab.close();
  }
}
