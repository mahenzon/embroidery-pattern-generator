// Run with playwright-cli run-code --filename=scripts/smoke-layout.js
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const button = name => page.getByRole("button", { name, exact: true });
  const sizes = [320, 375, 460, 640, 768, 1024, 1280];
  const checkLayouts = async selector => {
    for (const width of sizes) {
      await page.setViewportSize({ width, height: 820 });
      const problem = await page.evaluate(selector => {
        if (document.documentElement.scrollWidth > innerWidth) return "page overflow";
        const items = Array.from(document.querySelectorAll(selector), el => el.getBoundingClientRect());
        if (!items.length) return "no controls";
        for (const [index, a] of items.entries()) {
          if (a.left < 0 || a.right > innerWidth) return "control outside viewport";
          for (const b of items.slice(index + 1)) {
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)
              return "overlap";
          }
        }
      }, selector);
      if (problem) throw new Error(selector + " at " + width + "px: " + problem);
    }
  };
  await page.goto("http://localhost:8080/?lang=en" + (snapshot ? "&snapshot=1" : ""));
  const slider = page.getByRole("slider", { name: /Compare the original/ });
  const initial = await slider.inputValue();
  const original = button("Photo");
  const stitched = page.locator("figure").getByRole("button", { name: "Stitched", exact: true });
  await original.press("Enter");
  if (await slider.inputValue() !== "100" || await original.getAttribute("aria-pressed") !== "true")
    throw new Error("Keyboard did not show the full original");
  await stitched.click();
  if (await slider.inputValue() !== "0" || await stitched.getAttribute("aria-pressed") !== "true")
    throw new Error("Could not show the full pattern");
  await stitched.click();
  if (await slider.inputValue() !== initial) throw new Error("Could not restore the split view");
  await checkLayouts("figcaption > *, figure > div > button");
  await button("Русский").click();
  await page.getByRole("link", { name: "Все примеры" }).waitFor();
  await checkLayouts("figcaption > *, figure > div > button");
  await page.getByRole("link", { name: "Все примеры" }).click();
  await button("Выбрать: Робот").waitFor();
  await checkLayouts(".editor-steps > li");
  await button("English").click();
  await button("Choose Robot").waitFor();
  await checkLayouts(".editor-steps > li");
  return "Comparison toggles and " + sizes.length + " home and gallery widths in both languages passed";
}
