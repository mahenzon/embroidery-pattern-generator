// Run with playwright-cli run-code --filename=scripts/smoke-dmc.js
// prettier-ignore
async (page) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const thread = (code) => page.getByRole("slider", { name: "Частота цвета DMC " + code, exact: true });
  const standard = page.getByRole("checkbox", { name: /Только основные оттенки/ });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("http://localhost:8080/upload?tab=demo");
  await button("Выбрать: Робот").click();
  await page.getByText(/800 × 600 пикс/).waitFor();
  await button("Применить").click();
  await button("Далее").click();
  await page.getByText("Цвета DMC (5)").waitFor();
  await button("Расширенные настройки").click();
  await thread("806").waitFor();
  await button("Справочник DMC").click();
  const search = page.getByRole("searchbox", { name: "Поиск по каталогу DMC" });
  const results = page.getByRole("list", { name: "Нити DMC" });
  const lookup = async (query, expected) => {
    await search.fill(query);
    const first = results.getByRole("listitem").first();
    await first.getByText(expected, { exact: true }).waitFor();
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      throw new Error("Thread reference overflows at mobile width");
  };
  await lookup("3884", "3884");
  await results.getByText(/Замена DMC 04/).waitFor();
  await lookup("White", "Blanc");
  await lookup("001", "01");
  await lookup("4500", "Columbine Gardens");
  await lookup("#0057FF", "798");
  await lookup("#3D95A5", "806");
  await standard.check();
  await thread("3810").waitFor();
  await results.getByText("3810", { exact: true }).waitFor();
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
  await page.goto("http://localhost:8080/upload");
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
  return "Catalog, standard-only rematch, reload, reset and 256 accent stitches passed";
}
