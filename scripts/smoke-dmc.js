// Run with playwright-cli run-code --filename=scripts/smoke-dmc.js
// prettier-ignore
async (page) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const thread = (code) => page.getByRole("slider", { name: "Частота цвета DMC " + code, exact: true });
  const standard = page.getByRole("checkbox", { name: /Только основные оттенки/ });
  await page.setViewportSize({ width: 375, height: 812 });
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const editor = "http://localhost:8080/upload" + (snapshot ? "?snapshot=1" : "");
  await page.goto(editor + (snapshot ? "&" : "?") + "tab=demo");
  await button("Выбрать: Робот").click();
  await page.getByText(/800 × 600 пикс/).waitFor();
  await button("Применить").click();
  const workers = [];
  const recordWorker = (worker) => workers.push(worker.url());
  page.on("worker", recordWorker);
  await button("Далее").click();
  const palette = page.getByRole("list", { name: "Цвета DMC (5)" });
  await palette.getByText("806", { exact: true }).waitFor();
  if ((await palette.getByRole("listitem").count()) !== 5)
    throw new Error("Expected just the five threads used by the robot");
  if (await button("Справочник DMC").count() || await page.getByRole("searchbox").count())
    throw new Error("The palette should not include a catalog or search");
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    throw new Error("The palette overflows at mobile width");
  const chart = page.getByLabel("Схема в цветах DMC");
  const before = await chart.evaluate((el) => el.toDataURL());
  await button("До подбора ниток").click();
  const original = page.getByLabel("Кадр до подбора ниток");
  await original.waitFor();
  await page.waitForFunction((previous) => document.querySelector("canvas")?.toDataURL() !== previous, before);
  await button("До подбора ниток").click();
  await chart.waitFor();
  await page.waitForFunction((previous) => document.querySelector("canvas")?.toDataURL() === previous, before);
  await button("Расширенные настройки").click();
  await thread("806").waitFor();
  await button("Исключить DMC 806").click();
  await page.getByRole("list", { name: "Цвета DMC (4)" }).waitFor();
  await button("Вернуть DMC 806").click();
  await palette.getByText("806", { exact: true }).waitFor();
  if (workers.length !== 1)
    throw new Error("Changing thread frequencies should reuse a single DMC worker");
  await standard.check();
  await thread("3810").waitFor();
  page.off("worker", recordWorker);
  if (workers.length !== 2)
    throw new Error("Changing the DMC catalog should invalidate the previous match");
  await palette.getByText("3810", { exact: true }).waitFor();
  if (await thread("806").count()) throw new Error("Regional shade survived filtering");
  await button("Далее").click();
  await page.getByText("Нитки DMC (5)").waitFor();
  await page.reload();
  await page.getByText("Нитки DMC (5)").waitFor();
  await button("Назад").click();
  await button("Расширенные настройки").click();
  await thread("3810").waitFor();
  if (!(await standard.isChecked())) throw new Error("Palette filter lost on reload");
  await button("Сбросить настройки").click();
  await thread("806").waitFor();
  // Exercise the real worker and PNG path, including the dense photo cache.
  await page.goto(editor);
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 257;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(257, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x <= 256; x++)
        image.data.set(x === 256 ? [227, 29, 66, 255] : [0, x, y, 255], 4 * (y * 257 + x));
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL().split(",")[1];
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "accent.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  });
  await page.getByText(/257 × 256 пикс/).waitFor();
  await button("Применить").click();
  await page.getByRole("textbox", { name: "Ширина схемы, крестиков" }).fill("257");
  await button("Далее").click();
  await page.getByText("Цвета DMC (12)").waitFor();
  const red = await page.getByLabel("Схема в цветах DMC").evaluate((canvas) => {
    const stripe = canvas.getContext("2d").getImageData(256, 0, 1, 256).data;
    let count = 0;
    for (let i = 0; i < stripe.length; i += 4)
      if (stripe[i] === 227 && stripe[i + 1] === 29 && stripe[i + 2] === 66) count++;
    return count;
  });
  if (red !== 256) throw new Error("Lost DMC 666 accent, remaining stitches: " + red);
  // A transfer error must fall back locally, using the same decoded source.
  await page.evaluate(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function () {
      Worker.prototype.postMessage = send;
      this.dispatchEvent(new MessageEvent("messageerror"));
    };
  });
  try {
    await page.getByLabel("Количество цветов DMC").press("Home");
    await page.getByText("Цвета DMC (1)").waitFor();
    await page.getByRole("button", { name: "Далее", disabled: false, exact: true }).waitFor();
  } finally {
    await page.goto(editor);
  }
  return "DMC comparison, worker reuse, rematching, recovery, reload and 256 accent stitches passed";
}
