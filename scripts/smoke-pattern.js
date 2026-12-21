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
    // The server renders the upload controls before React attaches the picker.
    // UploadFlow moves focus into the editor when the step is ready.
    await page.locator("main :focus").waitFor();
    await page.locator("input[type=file]").setInputFiles({
      name: "broken.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    await page.locator("main [role=alert]").waitFor();
    await button("Демо-картинки").click();
    await button("Выбрать: Звезда").click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await page.goBack();
    await button("Выбрать: Звезда").waitFor();
    assert(new URL(page.url()).searchParams.get("tab") === "demo", "Lost the selected tab");
    await page.goForward();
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
    // Reload mid-edit. Only the last valid settings should be restored.
    await width.fill("1501");
    assert(await button("Далее").isDisabled(), "Oversized width accepted");
    await page.reload();
    assert((await width.inputValue()) === "137", "Reload lost the edited width");
    assert((await button("16").getAttribute("aria-pressed")) === "true", "Reload lost the fabric count");
    await button("Далее").click();
    await page.getByText("137 × 103 клеток").waitFor();
    await button("Расширенные настройки").click();
    await page.getByLabel("Количество цветов DMC").press("Home");
    await page.getByText("Цвета DMC (1)").waitFor();
    await page.goBack();
    await width.waitFor();
    await page.goForward();
    assert((await page.getByLabel("Количество цветов DMC").inputValue()) === "1", "History lost palette edits");
    await page.getByText("Цвета DMC (1)").waitFor();
    await button("Расширенные настройки").click();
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
    const speed = page.getByRole("spinbutton");
    await speed.fill("");
    assert(await button("Скачать PDF").isDisabled(), "Invalid speed accepted for PDF");
    for (const [format, extension, signature] of [
      ["SAGA", "saga", "504b0304"],
      ["Paradise", "dize", "44495a45"],
      ["PNG", "png", "89504e47"],
      ["PDF", "pdf", "25504446"],
    ]) {
      if (format === "PDF") await speed.fill("125");
      assert(await button("Скачать " + format).isEnabled(), "Disabled: " + format);
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        button("Скачать " + format).click(),
      ]);
      assert(
        !(await download.failure()) &&
          download.suggestedFilename().endsWith("." + extension),
        "Download failed: " + format
      );
      const stream = await download.createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      assert(
        Buffer.concat(chunks).subarray(0, 4).toString("hex") === signature,
        "Unexpected file signature: " + format
      );
    }
    await button("Назад").click();
    await page.getByText("Расширенные настройки").waitFor();
    await button("Назад").click();
    assert((await width.inputValue()) === "137", "Width was rounded or lost");
    // Re-enter an earlier palette history entry after a change of aspect.
    await page.setViewportSize({ width: 320, height: 640 });
    await button("Назад").click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await checkWidth();
    await button("1:1").click();
    await page.getByText(/600 × 600 пикс/).waitFor();
    await button("Применить").click();
    await page.getByText("137 × 137", { exact: true }).waitFor();
    await page.goBack();
    await page.getByText(/600 × 600 пикс/).waitFor();
    await page.goBack();
    await width.waitFor();
    await page.goBack();
    const chart = page.getByLabel("Схема в цветах DMC");
    await chart.waitFor();
    assert(
      await chart.evaluate((el) => el.width === 137 && el.height === 137),
      "History restored stale dimensions after a square crop"
    );
    // A zoom chosen on a phone can be smaller than Fit on a larger screen.
    await button("Назад").click();
    await width.fill("30");
    await button("Далее").click();
    await button("Далее").click();
    await button("Приблизить").click();
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.waitForFunction(() => document.querySelector("canvas")?.clientWidth > 500);
    await page.getByText("100%", { exact: true }).waitFor();
    await button("По размеру экрана").click();
    await button("Символы").click();
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForFunction(() => document.querySelector("canvas")?.clientWidth < 320);
    assert(
      await viewport.evaluate((el) => el.scrollWidth >= 30 * 12),
      "Resizing shrank visible symbols below 12 pixels per stitch"
    );
    await checkWidth();
    assert(!errors.length, errors.join("\n"));
    return "Upload, crop, exact width, exclusions, recovery, zoom, reload and downloads passed";
  } finally {
    page.off("pageerror", onError);
  }
}
