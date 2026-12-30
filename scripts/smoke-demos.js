// Run with playwright-cli run-code --filename=scripts/smoke-demos.js
// prettier-ignore
async (page) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const gallery = "http://localhost:8080/upload?tab=demo&lang=ru" + (snapshot ? "&snapshot=1" : "");
  const field = page.getByRole("textbox", { name: "Ширина схемы, крестиков" });
  const preview = page.getByLabel("Предварительный размер схемы без подбора ниток");
  const chart = page.getByLabel("Схема в цветах DMC");
  const resize = async (width) => {
    await field.fill(String(width));
    await page.waitForFunction((w) =>
      document.querySelector('[aria-label="Предварительный размер схемы без подбора ниток"]')?.width === w, width);
  };
  // Check the raw preview BEFORE thread selection and island cleanup can hide
  // an error. Each stitch needs a matching source pixel inside its footprint.
  const inspectGrid = async (canvas, url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const original = document.createElement("canvas");
    const sw = original.width = image.naturalWidth;
    const sh = original.height = image.naturalHeight;
    const ctx = original.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const source = new Uint32Array(ctx.getImageData(0, 0, sw, sh).data.buffer);
    const { width, height } = canvas;
    const data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
    const grid = new Uint32Array(data.buffer);
    const pixels = new Map();
    let fabric = 0, isolated = 0, unsupported = 0;
    for (let i = 0; i < grid.length; i++) {
      const ink = grid[i];
      const p = i * 4;
      if (!data[p + 3] || (data[p] === 252 && data[p + 1] === 251 && data[p + 2] === 248)) {
        fabric++;
        continue;
      }
      pixels.set(ink, (pixels.get(ink) ?? 0) + 1);
      const x = i % width, y = Math.floor(i / width);
      if (!(x && grid[i - 1] === ink) && !(x + 1 < width && grid[i + 1] === ink) &&
          grid[i - width] !== ink && grid[i + width] !== ink) isolated++;
      let found = false;
      for (let sy = Math.floor(y * sh / height); !found && sy < (y + 1) * sh / height; sy++) {
        for (let sx = Math.floor(x * sw / width); sx < (x + 1) * sw / width; sx++) {
          if (source[sy * sw + sx] === ink) {
            found = true;
            break;
          }
        }
      }
      if (!found) unsupported++;
    }
    return { width, height, fabric, isolated, unsupported, threads: [...pixels.values()] };
  };
  const results = [];
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(gallery);
  const cards = page.getByRole("button", { name: /^Выбрать: / });
  await cards.first().waitFor();
  const demos = await cards.evaluateAll((items) =>
    items.map((item) => {
      const details = document.getElementById(item.getAttribute("aria-describedby"));
      const [width, height, colors] = details.innerText.match(/\d+/g).map(Number);
      return { name: item.getAttribute("aria-label"), url: item.querySelector("img").src, width, height, colors };
    })
  );
  if (demos.length !== 10) throw new Error("Missing demo cards");

  for (const demo of demos) {
    await button(demo.name).click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await button("Применить").click();
    if (Number(await field.inputValue()) !== demo.width)
      throw new Error(demo.name + " has the wrong starting width");
    for (const width of [40, 56, 72, 100, 137]) {
      const height = Math.round(width * demo.height / demo.width);
      await resize(width);
      const raw = await preview.evaluate(inspectGrid, demo.url);
      if (raw.unsupported || raw.isolated || raw.threads.length !== demo.colors)
        throw new Error(demo.name + " before DMC " + JSON.stringify(raw));
      await button("Далее").click();
      await chart.waitFor();
      await page.getByRole("button", { name: "Далее", disabled: false, exact: true }).waitFor();
      const counts = await chart.evaluate(inspectGrid, demo.url);
      if (
        counts.width !== width || counts.height !== height ||
        counts.unsupported || counts.fabric !== raw.fabric ||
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
  // Reproduce the 107% square crop in the original bug report. A PNG
  // re-upload of the same crop must work without the demo's declared inks.
  const robot = button("Выбрать: Робот");
  const png = await robot.locator("img").evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 561;
    canvas.getContext("2d").drawImage(img, 119.5, 19.5, 561, 561, 0, 0, 561, 561);
    return canvas.toDataURL().split(",")[1];
  });
  const checkEyes = (canvas) => {
    const data = canvas.getContext("2d").getImageData(0, 0, 56, 56).data;
    const color = (x, y) => {
      const i = 4 * (y * 56 + x);
      return (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    };
    let yellow = 0;
    for (let y = 17; y <= 26; y++) {
      for (let x = 17; x < 28; x++) {
        const c = color(x, y);
        if (c !== color(55 - x, y)) throw new Error("Asymmetric eyes");
        if (c === 0xffc840) yellow++;
        else if (c !== 0x0e365c) throw new Error("Stray color in eye at " + [x, y]);
      }
    }
    if (yellow < 32 || yellow > 48) throw new Error("Eye shape lost");
  };
  await robot.click();
  await page.getByText(/800 × 600 пикс/).waitFor();
  await button("1:1").click();
  const zoom = page.getByRole("slider", { name: "Масштаб кадра" });
  for (let i = 0; i < 7; i++) await zoom.press("ArrowRight");
  for (const upload of [false, true]) {
    if (upload) {
      await page.goto(gallery);
      await button("Загрузить").click();
      await page.locator("input[type=file]").setInputFiles({
        name: "robot.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
      });
    }
    await page.getByText(/561 × 561 пикс/).waitFor();
    await button("Применить").click();
    await resize(56);
    await preview.evaluate(checkEyes);
    await button("Далее").click();
    await chart.evaluate(checkEyes);
  }
  return results;
}
