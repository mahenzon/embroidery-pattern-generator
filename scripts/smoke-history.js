// Run with playwright-cli run-code --filename=scripts/smoke-history.js
// Measure click to a committed DMC palette in the page, excluding CLI overhead.
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  await page.goto("http://localhost:8080/upload?lang=en" + (snapshot ? "&snapshot=1" : ""));
  const button = name => page.getByRole("button", { name, exact: true });
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(480, 360);
    let seed = 1349245;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      pixels.data[i] = Math.floor((i / 4 % 480) / 2);
      pixels.data[i + 1] = Math.floor(Math.floor(i / 1920) / 1.5);
      pixels.data[i + 2] = seed >>> 24;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas.toDataURL().split(",")[1];
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "history.png", mimeType: "image/png", buffer: Buffer.from(image, "base64"),
  });
  await page.getByText(/480 × 360 px/).waitFor();
  await button("Apply").click();
  await page.locator("#stitch-width").fill("480");
  await button("Next").click();
  const chart = page.locator('main canvas[aria-busy="false"]');
  await page.getByText("DMC colors (12)", { exact: true }).waitFor();
  const before = await chart.evaluate(el => el.toDataURL());
  await page.getByLabel("Number of DMC colors", { exact: true }).press("ArrowRight");
  await page.getByText("DMC colors (13)", { exact: true }).waitFor();
  const after = await chart.evaluate(el => el.toDataURL());
  if (before === after) throw new Error("Changing the palette had no effect");
  const timings = [];
  const workers = [];
  const record = worker => workers.push(worker.url());
  page.on("worker", record);
  try {
    for (let i = 0; i < 6; i++) {
      const undo = i % 2 === 0;
      const elapsed = await button(undo ? "Undo change" : "Redo change").evaluate((el, count) =>
        new Promise((resolve, reject) => {
          const start = performance.now();
          const observer = new MutationObserver(() => {
            if (document.querySelector("#palette-threads")?.textContent !== "DMC colors (" + count + ")" ||
                !document.querySelector('main canvas[aria-busy="false"]')) return;
            observer.disconnect();
            clearTimeout(timer);
            resolve(performance.now() - start);
          });
          const timer = setTimeout(() => {
            observer.disconnect();
            reject(new Error("Palette did not settle"));
          }, 15000);
          observer.observe(document.querySelector("main"), { attributes: true, childList: true, characterData: true, subtree: true });
          el.click();
        }), undo ? 12 : 13);
      timings.push(elapsed);
      if (await chart.evaluate(el => el.toDataURL()) !== (undo ? before : after))
        throw new Error("History restored different pixels");
    }
  } finally {
    page.off("worker", record);
  }
  if (workers.length) throw new Error("Undo/redo started " + workers.length + " new workers");
  timings.sort((a, b) => a - b);
  return { medianMs: (timings[2] + timings[3]) / 2, workers: workers.length, timings };
}
