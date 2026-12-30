// Run with playwright-cli run-code --filename=scripts/smoke-ux.js
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const button = name => page.getByRole("button", { name, exact: true });
  const expect = (ok, message) => { if (!ok) throw new Error(message); };
  const errors = [];
  const onError = error => errors.push(error.message);
  const onDownload = file => errors.push("Unexpected download: " + file.suggestedFilename());
  page.on("pageerror", onError);
  page.on("download", onDownload);
  try {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("http://localhost:8080/upload?tab=demo&lang=ru" + (snapshot ? "&snapshot=1" : ""));
    await button("Выбрать: Робот").click();
    await page.getByText(/800 × 600 пикс/).waitFor();
    await button("Применить").click();
    const width = page.locator("#stitch-width");
    await width.fill("146");
    await width.press("ArrowUp");
    await width.press("Shift+ArrowDown");
    expect(await width.inputValue() === "137", "Exact width keyboard adjustment failed");
    await width.fill("");
    await button("Задать ширину 137").waitFor();
    await width.press("ArrowDown");
    expect(await width.inputValue() === "137", "Empty width recovery lost the last valid edit");
    await width.fill("1501");
    await width.press("Escape");
    expect(await width.inputValue() === "137", "Invalid width recovery lost the last valid edit");
    await button("Далее").click();
    const palette = page.getByLabel("Количество цветов DMC");
    const undo = button("Отменить изменение");
    const redo = button("Повторить изменение");
    await page.getByText("Цвета DMC (5)").waitFor();
    expect(await undo.isDisabled() && await redo.isDisabled(), "Palette history should start empty");
    // A drag produces many input events but must consume a single undo.
    await palette.evaluate(el => el.scrollIntoView({ block: "center" }));
    const box = await palette.boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.25, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.75, y, { steps: 6 });
    await page.mouse.up();
    expect(await palette.inputValue() !== "12", "Slider drag had no effect");
    await undo.click();
    expect(await palette.inputValue() === "12" && await undo.isDisabled(), "One drag needs multiple undo operations");
    await button("Расширенные настройки").click();
    const threshold = page.getByLabel("Порог детализации", { exact: true });
    await threshold.press("ArrowRight");
    await button("Исключить DMC 806").click();
    await page.getByText("Цвета DMC (4)").waitFor();
    await undo.click();
    await page.getByText("Цвета DMC (5)").waitFor();
    await redo.click();
    await page.getByText("Цвета DMC (4)").waitFor();
    await button("Вернуть все нити").click();
    await page.getByText("Цвета DMC (5)").waitFor();
    expect(await threshold.inputValue() === "3" && await palette.inputValue() === "12", "Thread recovery reset other settings");
    await palette.press("Control+z");
    await page.getByText("Цвета DMC (4)").waitFor();
    await palette.press("Control+Shift+z");
    await page.getByText("Цвета DMC (5)").waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Palette controls overflow on mobile");
    await button("Далее").click();
    const speed = page.getByRole("spinbutton");
    await speed.fill("123");
    await speed.fill("");
    await button("Указать скорость").click();
    await speed.press("Escape");
    expect(await speed.inputValue() === "123", "Speed recovery lost the last valid value");
    const pdf = button("Скачать PDF");
    expect(await pdf.getAttribute("aria-busy") === "false", "PDF is already exporting");
    await speed.press("Enter");
    expect(await pdf.evaluate(el => el === document.activeElement), "Enter should focus PDF without downloading");
    expect(await pdf.getAttribute("aria-busy") === "false", "Enter started PDF export");
    expect(!errors.length, errors.join("\n"));
    return "Exact width, palette undo/redo, selective thread restore and keyboard PDF recovery passed";
  } finally {
    page.off("pageerror", onError);
    page.off("download", onDownload);
  }
}
