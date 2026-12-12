// Run with playwright-cli run-code --filename=scripts/smoke-pattern.js
// The CLI requires a function expression without a trailing semicolon.
// prettier-ignore
async (page) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const checkWidth = async () => {
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      ),
      "Page overflows on mobile"
    );
  };
  const errors = [];
  const onError = (error) => errors.push(error.message);
  page.on("pageerror", onError);
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("http://localhost:8080");
    const comparison = page.getByLabel("Сравнить оригинал и вышивку");
    await comparison.press("End");
    assert(
      (await comparison.inputValue()) === "100",
      "Comparison is not keyboard accessible"
    );
    await checkWidth();
    await page.getByRole("link", { name: "Загрузить изображение" }).click();
    await page.locator("input[type=file]").setInputFiles({
      name: "broken.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    await page.locator("main [role=alert]").waitFor();
    await button("Демо-картинки").click();
    await button("Выбрать: Звезда").click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await button("Применить").click();
    const width = page.getByRole("textbox", {
      name: "Ширина схемы, крестиков",
    });
    await width.fill("");
    assert(await button("Далее").isDisabled(), "Empty width accepted");
    await width.fill("137");
    await button("16").click();
    await checkWidth();
    await button("Далее").click();
    await page.getByText("137 × 103 клеток").waitFor();
    await button("Расширенные настройки").click();
    await page.getByLabel("Количество цветов DMC").press("Home");
    await page.getByText("Цвета DMC (1)").waitFor();
    const frequency = page.getByRole("slider", { name: /Частота цвета DMC/ });
    assert((await frequency.count()) === 1, "Stale thread control");
    await frequency.press("Home");
    await page.getByText(/Схема пуста/).waitFor();
    assert(await button("Далее").isDisabled(), "Empty chart can be exported");
    await button("Сбросить настройки").click();
    await button("Далее").click();
    await page.getByText("Канва 16 ct").waitFor();
    await button("Символы").click();
    const viewport = page.getByRole("region", { name: "Прокрутка схемы" });
    await page.waitForFunction(() => {
      const el = document.querySelector('[aria-label="Прокрутка схемы"]');
      return el && el.scrollWidth > el.clientWidth;
    });
    await button("По размеру экрана").click();
    assert(
      await viewport.evaluate((el) => el.scrollWidth === el.clientWidth),
      "Fit leaves clipping"
    );
    await checkWidth();
    await page.reload();
    await page.getByText("Нитки DMC (1)").waitFor();
    await page.getByRole("spinbutton").fill("125");
    for (const format of ["PNG", "PDF"]) {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        button("Скачать " + format).click(),
      ]);
      assert(
        !(await download.failure()) &&
          download.suggestedFilename().endsWith("." + format.toLowerCase()),
        "Download failed: " + format
      );
    }
    await button("Назад").click();
    await page.getByText("Расширенные настройки").waitFor();
    await button("Назад").click();
    assert((await width.inputValue()) === "137", "Width was rounded or lost");
    assert(!errors.length, errors.join("\n"));
    return "Upload, crop, exact width, exclusions, recovery, zoom, reload and downloads passed";
  } finally {
    page.off("pageerror", onError);
  }
}
