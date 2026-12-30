// Run in a fresh playwright-cli session before any visits to the editor.
// prettier-ignore
async (page) => {
  const expect = (ok, message) => { if (!ok) throw new Error(message); };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const origin = "http://localhost:8080";
  await page.setViewportSize({ width: 375, height: 812 });
  if (new URL(page.url()).pathname === "/offline-preview/open.html") {
    await page.waitForURL(url => url.origin === origin && url.pathname === "/", { timeout: 90000 });
  } else if (new URL(page.url()).searchParams.get("snapshot") !== "1") {
    await page.goto(origin);
  }
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  await button("Русский").click();
  await button("Установить").click();
  await page.getByText("Готово к работе без сети", { exact: true }).waitFor({ timeout: 90000 });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    const data = await (await fetch(link.href)).json();
    const icons = await Promise.all(data.icons.map(async icon => {
      const file = new Image();
      file.src = new URL(icon.src, link.href).href;
      await file.decode();
      return file.naturalWidth + "x" + file.naturalHeight === icon.sizes;
    }));
    return {
      icons: icons.every(Boolean),
      standalone: data.display === "standalone",
      scope: new URL(data.scope, link.href).href,
      start: new URL(data.start_url, link.href).href,
      fits: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  expect(manifest.standalone && manifest.icons && manifest.fits, "Invalid manifest, icons or phone layout");
  expect(manifest.scope === origin + "/" && manifest.start === manifest.scope, "Invalid app scope");
  await button("Закрыть").click();
  const context = page.context();
  const workerErrors = [];
  const workers = [];
  const onWorker = worker => workers.push(worker.url());
  const onConsole = msg => {
    if (msg.type() === "error") workerErrors.push(msg.text());
  };
  page.on("worker", onWorker);
  page.on("console", onConsole);
  await context.setOffline(true);
  try {
    await page.goto(manifest.start);
    await button("Русский").click();
    await button("Без сети").waitFor();
    expect(await page.evaluate(() => !navigator.onLine), "Browser is still online");
    await page.getByLabel("Сравнить оригинал и вышивку").waitFor();
    await page.getByRole("link", { name: "Попробовать пример" }).click();
    await page.getByRole("button", { name: "Выбрать: Робот" }).waitFor();
    await page.setViewportSize({ width: 820, height: 1180 });
    const designs = await page.getByRole("button", { name: /^Выбрать: / }).evaluateAll(async cards => {
      await Promise.all(cards.map(card => card.querySelector("img").decode()));
      return cards.length;
    });
    expect(designs === 10, "Incomplete offline gallery");
    await button("Выбрать: Робот").click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await button("Применить").click();
    await button("Далее").click();
    const palette = page.getByRole("list", { name: "Цвета DMC (5)" });
    await palette.getByText("806", { exact: true }).waitFor();
    await button("Далее").click();
    await page.reload();
    await page.getByText("Нитки DMC (5)").waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Tablet overflow");
    for (const format of ["PNG", "PDF", "SAGA", "Paradise"]) {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        button("Скачать " + format).click(),
      ]);
      expect(!(await download.failure()), "Offline download failed: " + format);
    }
    expect(workers.length >= 4, "The chart and export workers did not start");
    expect(!workerErrors.length, workerErrors.join("\n"));
    const healthCached = await page.evaluate(async () => !!(await caches.match("/api/health")));
    expect(!healthCached, "The service worker cached a health response");
  } finally {
    page.off("worker", onWorker);
    page.off("console", onConsole);
    await context.setOffline(false);
  }
  if (snapshot) {
    await page.goto(origin + "/?snapshot=1&lang=ru");
    await page.getByRole("link", { name: "Попробовать пример" }).click();
    await button("Выбрать: Робот").waitFor();
    const url = new URL(page.url());
    expect(url.searchParams.get("snapshot") === "1" && url.searchParams.get("tab") === "demo", "Lost the explicit preview on editor navigation");
    await page.reload();
    await button("Выбрать: Робот").waitFor();
    await page.getByRole("link", { name: "PatternCraft", exact: true }).click();
    await page.getByLabel("Сравнить оригинал и вышивку").waitFor();
    expect(new URL(page.url()).searchParams.get("snapshot") === "1", "Lost the explicit preview on home navigation");
  }
  return "Cold offline launch, gallery, cropping, sizing, DMC palette, tablet reload, workers and downloads passed";
}
