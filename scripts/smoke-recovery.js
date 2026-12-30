// Run with playwright-cli run-code --filename=scripts/smoke-recovery.js
// prettier-ignore
async (page) => {
  const button = name => page.getByRole("button", { name, exact: true });
  const errors = [];
  const onError = error => errors.push(error.message);
  const retry = button("Повторить просмотр");
  const checkWidth = async () => {
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      throw new Error("Recovery or download controls overflow on mobile");
  };
  page.on("pageerror", onError);
  try {
    await page.setViewportSize({ width: 320, height: 720 });
    const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
    await page.goto("http://localhost:8080/upload?tab=demo&lang=ru" + (snapshot ? "&snapshot=1" : ""));
    await button("Выбрать: Робот").click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await button("Применить").click();
    await page.getByRole("textbox", { name: "Ширина схемы, крестиков" }).fill("500");
    const ticks = await page.locator("[data-width-labels] span:visible").evaluateAll(nodes =>
      nodes.map(el => el.getBoundingClientRect()).map(({ left, right }) => ({ left, right }))
    );
    if (ticks.length < 2 || ticks.some((tick, i) => i && tick.left <= ticks[i - 1].right))
      throw new Error("Overlapping width labels on a narrow phone");
    await button("Далее").click();
    const palette = page.getByLabel("Схема в цветах DMC");
    await palette.waitFor();
    // Recover a context reclaimed after rendering the palette.
    await palette.dispatchEvent("contextlost");
    await checkWidth();
    await retry.click();
    await palette.waitFor();
    // Refuse the next allocation. Losing a preview must not lose the design.
    await page.evaluate(() => {
      const proto = HTMLCanvasElement.prototype;
      const get = proto.getContext;
      proto.getContext = function () {
        proto.getContext = get;
        return null;
      };
    });
    await button("Далее").click();
    await retry.waitFor();
    await checkWidth();
    const parts = page.getByRole("combobox", { name: "Часть PDF" });
    await parts.selectOption({ index: 1 });
    // Keep the display unavailable during export. PDF generation must use
    // the stitch grid directly, even when no canvas can be allocated.
    await page.evaluate(() => {
      const proto = HTMLCanvasElement.prototype;
      const get = proto.getContext;
      proto.getContext = () => null;
      window.restoreCanvas = () => { proto.getContext = get; };
    });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.waitForEvent("worker"),
      button("Скачать PDF").click(),
    ]).finally(() => page.evaluate(() => window.restoreCanvas()));
    if (await download.failure() || download.suggestedFilename() !== "patterncraft-schema-51-60.pdf")
      throw new Error("Wrong PDF part after the preview failed");
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const pdf = Buffer.concat(chunks).toString("latin1");
    if (!pdf.includes("/Width 500\n/Height 375\n/ColorSpace [/Indexed"))
      throw new Error("PDF overview is not the original indexed chart");
    const pages = Array.from(pdf.matchAll(/(\d+) 0 obj\s*<<\s*\/Type\s*\/Page\b/g), m => m[1]);
    const links = Array.from(pdf.matchAll(/\/Dest\s*\[(\d+) 0 R/g), m => m[1]);
    if (pages.length !== 12 || links.length !== 22 || links.some(id => !pages.includes(id)))
      throw new Error("Incorrect PDF part page count or broken local link");
    await retry.click();
    const chart = page.getByLabel("Схема 500 × 375");
    await chart.waitFor();
    await chart.dispatchEvent("contextlost");
    await retry.click();
    await chart.waitFor();
    if (await parts.inputValue() !== "1") throw new Error("Preview retry reset PDF selection");
    await checkWidth();
    if (errors.length) throw new Error(errors.join("\n"));
    return "Palette and chart recovery, export without a display and all links in part 2 passed";
  } finally {
    page.off("pageerror", onError);
  }
}
