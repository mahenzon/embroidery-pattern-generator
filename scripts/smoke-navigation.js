// Run with playwright-cli run-code --filename=scripts/smoke-navigation.js
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto("http://localhost:8080/upload?tab=demo" + (snapshot ? "&snapshot=1" : ""));
  const button = name => page.getByRole("button", { name });
  await button(/^(Выбрать: Робот|Choose Robot)$/).click();
  await button(/^(Применить|Apply)$/).click();
  const next = button(/^(Далее|Next)$/);
  await next.click();
  await next.click();
  const view = page.locator("main [aria-describedby=stitch-help]");
  const position = () => view.evaluate(el => [el.scrollLeft, el.scrollTop, el.scrollWidth, el.clientWidth]);
  await view.focus();
  await view.press("=");
  await view.press("=");
  const box = await view.boundingBox();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  const [left, top, width, client] = await position();
  if (width <= client || !left || !top) throw new Error("Keyboard zoom lost the center");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 48, y - 32, { steps: 4 });
  await page.mouse.up();
  const scrolled = await position();
  if (scrolled[0] !== left + 48 || scrolled[1] !== top + 32)
    throw new Error("Mouse drag failed to pan the chart");
  const selection = page.locator("main [role=status]").filter({ hasText: /Ряд|Row/ });
  if (await selection.count()) throw new Error("A drag must not select a stitch");
  await page.mouse.click(x - 48, y - 32);
  await selection.waitFor();
  const original = await selection.innerText();
  await view.press("Escape");
  await view.dispatchEvent("wheel", { ctrlKey: true, deltaY: -1, clientX: x - 48, clientY: y - 32 });
  await page.waitForFunction(w => document.querySelector("[aria-describedby=stitch-help]").scrollWidth > w, width);
  await page.mouse.click(x - 48, y - 32);
  if ((await selection.innerText()) !== original) throw new Error("Wheel zoom moved the stitch under the pointer");
  await view.press("Escape");
  const center = () => view.evaluate(el => [el.scrollLeft + el.clientWidth / 2, el.scrollTop + el.clientHeight / 2]);
  const before = await center();
  await page.setViewportSize({ width: 375, height: 768 });
  await page.waitForFunction(() => document.querySelector("main canvas")?.clientWidth < 375);
  if ((await center()).some((v, i) => Math.abs(v - before[i]) > 1))
    throw new Error("Resizing moved the center of the zoomed chart");
  await view.press("0");
  const fitted = await position();
  if (fitted[0] || fitted[1] || fitted[2] !== fitted[3]) throw new Error("Keyboard fit left scrollbars");
  return "Mouse panning, click selection, wheel anchoring, resize and keyboard zoom passed";
}
