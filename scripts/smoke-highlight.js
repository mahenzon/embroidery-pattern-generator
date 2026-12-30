// Run with playwright-cli run-code --filename=scripts/smoke-highlight.js
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("http://localhost:8080/upload?tab=demo&lang=en" + (snapshot ? "&snapshot=1" : ""));
  const button = name => page.getByRole("button", { name, exact: true });
  const canvas = page.locator("main canvas");
  const bitmap = () => canvas.evaluate(el => el.toDataURL());
  const png = async () => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button("Download PNG").click(),
    ]);
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    return Buffer.concat(chunks);
  };
  await button("Choose Robot").click();
  await page.getByText(/800 × 600 px/).waitFor();
  await button("Apply").click();
  await button("Next").click();
  await page.getByText("DMC colors (5)", { exact: true }).waitFor();
  await button("Next").click();
  const thread = page.getByRole("button", { name: /Highlight DMC 806/ });
  await thread.waitFor();
  await button("Symbols").click();
  const view = page.locator("main [aria-describedby=stitch-help]");
  const position = () => view.evaluate(el => [el.scrollWidth, el.scrollHeight, el.scrollLeft, el.scrollTop].join(","));
  const full = await bitmap();
  const original = await position();
  const file = await png();
  await thread.scrollIntoViewIfNeeded();
  await thread.press("Enter");
  await button("Show all").waitFor();
  if (!await view.evaluate(el => el === document.activeElement))
    throw new Error("Keyboard focus stayed on the offscreen thread list");
  await page.keyboard.press("ArrowRight");
  await page.getByText(/^Row \d+ · Column \d+$/).waitFor();
  await page.keyboard.press("Escape");
  const highlight = await bitmap();
  if (highlight === full || await thread.getAttribute("aria-pressed") !== "true")
    throw new Error("Thread did not highlight");
  if (original !== await position()) throw new Error("Highlight lost zoom or pan");
  if (!file.equals(await png())) throw new Error("Highlight changed PNG export");
  await button("Русский").click();
  await page.getByRole("button", { name: /Выделить DMC 806/, pressed: true }).waitFor();
  if (await bitmap() !== highlight) throw new Error("Language switch reset the highlighted color");
  await button("Все цвета").click();
  if (await bitmap() !== full || original !== await position())
    throw new Error("Showing all colors did not restore the original chart");
  if (!await view.evaluate(el => el === document.activeElement))
    throw new Error("Clearing the highlight lost keyboard focus");
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    throw new Error("Thread highlight overflowed on mobile");
  return "Thread highlight, zoom, symbols, language, focus and byte-identical full PNG passed";
}
