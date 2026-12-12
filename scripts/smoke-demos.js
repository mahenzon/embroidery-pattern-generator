// Run with playwright-cli run-code --filename=scripts/smoke-demos.js
// prettier-ignore
async (page) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const gallery = "http://localhost:8080/upload?tab=demo";
  const results = [];
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(gallery);
  const cards = page.getByRole("button", { name: /^Выбрать: / });
  await cards.first().waitFor();
  const demos = await cards.evaluateAll((items) =>
    items.map((item) => {
      const details = document.getElementById(item.getAttribute("aria-describedby"));
      const [width, height, colors] = details.innerText.match(/\d+/g).map(Number);
      return { name: item.getAttribute("aria-label"), width, height, colors };
    })
  );
  if (demos.length !== 10) throw new Error("Missing demo cards");

  for (const demo of demos) {
    await button(demo.name).click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await button("Применить").click();
    const field = page.getByRole("textbox", { name: "Ширина схемы, крестиков" });
    if (Number(await field.inputValue()) !== demo.width)
      throw new Error(demo.name + " has the wrong starting width");
    for (const width of new Set([demo.width, 40, 100])) {
      const height = Math.round(width * demo.height / demo.width);
      await field.fill(String(width));
      await button("Далее").click();
      const chart = page.getByLabel("Схема в цветах DMC");
      await chart.waitFor();
      await page.getByRole("button", { name: "Далее", disabled: false, exact: true }).waitFor();
      const counts = await chart.evaluate((canvas) => {
        const { width, height } = canvas;
        const data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
        const pixels = new Map();
        const fabricColor = 0xfcfbf8;
        const color = (i) => (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2];
        let isolated = 0;
        for (let i = 0; i < width * height; i++) {
          const ink = color(i);
          pixels.set(ink, (pixels.get(ink) ?? 0) + 1);
          if (ink === fabricColor) continue;
          if (i % width && color(i - 1) === ink) continue;
          if ((i + 1) % width && color(i + 1) === ink) continue;
          if (i >= width && color(i - width) === ink) continue;
          if (i + width < width * height && color(i + width) === ink) continue;
          isolated++;
        }
        const fabric = pixels.get(fabricColor) ?? 0;
        pixels.delete(fabricColor);
        return { width, height, fabric, isolated, threads: [...pixels.values()] };
      });
      if (
        counts.width !== width || counts.height !== height ||
        counts.fabric < width * height * 0.2 || counts.isolated !== 0 ||
        counts.threads.length !== demo.colors ||
        counts.threads.some((n) => n < 4)
      ) throw new Error(demo.name + " " + JSON.stringify(counts));
      results.push({ name: demo.name, width, colors: demo.colors, stitches: width * height - counts.fabric });
      if (width === demo.width) {
        await button("Далее").click();
        await page.getByText(`Нитки DMC (${demo.colors})`).waitFor();
        await button("Назад").click();
        await chart.waitFor();
      }
      await button("Назад").click();
      await field.waitFor();
    }
    await button("Назад").click();
    await button("Другой пример").click();
    await cards.first().waitFor();
  }
  return results;
}
