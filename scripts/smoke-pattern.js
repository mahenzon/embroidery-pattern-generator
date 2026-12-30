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
    const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
    await page.goto(snapshot ? "http://localhost:8080/?snapshot=1" : "http://localhost:8080");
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
    const zoom = page.getByRole("slider", { name: "Масштаб кадра" });
    await button("Увеличить фото").click();
    assert(await zoom.getAttribute("aria-valuetext") === "110%", "Crop zoom lost a step");
    const crop = page.getByRole("group", { name: "Область кадрирования" });
    const image = page.getByRole("img", { name: "Исходное изображение" });
    const position = () => image.evaluate((img) => img.style.transform);
    const beforePan = await position();
    await crop.press("ArrowRight");
    assert(await position() !== beforePan, "Keyboard could not pan the crop");
    await button("Сбросить").click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await button("Применить").click();
    const width = page.getByRole("textbox", {
      name: "Ширина схемы, крестиков",
    });
    await width.fill("");
    assert(await button("Далее").isDisabled(), "Empty width accepted");
    await width.fill("137");
    const scale = page.getByRole("slider", { name: "Ширина схемы, крестиков" });
    assert(await scale.getAttribute("aria-valuetext") === "137", "Exact typed size missing on slider");
    await scale.press("ArrowRight");
    assert(await width.inputValue() === "140", "Next size skipped a step");
    await width.fill("137");
    await button("16").click();
    await checkWidth();
    // Reload mid-edit. Only the last valid settings should be restored.
    await width.fill("1501");
    assert(await button("Далее").isDisabled(), "Oversized width accepted");
    await button("Задать ширину 1500").waitFor();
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
    const stitch = page.getByRole("status").filter({ hasText: /Ряд \d+ · Столбец \d+/ });
    await viewport.press("Enter");
    await stitch.getByText("Ряд 52 · Столбец 69", { exact: true }).waitFor();
    assert((await stitch.innerText()).includes("DMC"), "No thread number for the central stitch");
    await viewport.press("ArrowRight");
    await stitch.getByText("Ряд 52 · Столбец 70", { exact: true }).waitFor();
    await viewport.press("Escape");
    await stitch.waitFor({ state: "hidden" });
    await viewport.locator("canvas").click();
    await stitch.getByText("Ряд 52 · Столбец 69", { exact: true }).waitFor();
    await button("Снять выделение").click();
    await stitch.waitFor({ state: "hidden" });
    await checkWidth();
    await page.reload();
    await page.getByText("Нитки DMC (1)").waitFor();
    const speed = page.getByRole("spinbutton");
    await speed.fill("");
    assert(await button("Скачать PDF").isDisabled(), "Invalid speed accepted for PDF");
    await button("Указать скорость").click();
    assert(await speed.evaluate(el => document.activeElement === el), "Cannot reach the invalid speed");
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
      const file = Buffer.concat(chunks);
      assert(
        file.subarray(0, 4).toString("hex") === signature,
        "Unexpected file signature: " + format
      );
      if (format === "PDF") {
        const pdf = file.toString("latin1");
        const pages = Array.from(pdf.matchAll(/(\d+) 0 obj\s*<<\s*\/Type\s*\/Page\b/g), m => m[1]);
        const targets = Array.from(pdf.matchAll(/\/Dest\s*\[(\d+) 0 R/g), m => m[1]);
        // 137 × 103 is six sections, plus the overview and legend.
        assert(pages.length === 8, "Unexpected number of PDF pages");
        assert(pages.every(id => targets.includes(id)), "Unreachable PDF section");
        assert(targets.filter(id => id === pages[0]).length === 7, "Missing PDF return link");
      }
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
    await button("Вернуться к этапу «Размер»").click();
    assert(await width.inputValue() === "30", "Step navigation lost the width");
    await button("Вернуться к этапу «Фото»").click();
    await button("Выбрать: Звезда").waitFor();
    assert(!errors.length, errors.join("\n"));
    return "Upload, crop, exact width, exclusions, recovery, zoom, reload and downloads passed";
  } finally {
    page.off("pageerror", onError);
  }
}
