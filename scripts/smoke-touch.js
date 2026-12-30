// Run with playwright-cli run-code --filename=scripts/smoke-touch.js
// prettier-ignore
async (page) => {
  // A narrow desktop window misses the touch-specific focus behavior.
  const context = await page.context().browser().newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 732 },
  });
  try {
    const phone = await context.newPage();
    const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
    await phone.goto(snapshot
      ? "http://localhost:8080/offline-preview/open.html?snapshot=1&lang=en"
      : "http://localhost:8080/?lang=en");
    const picker = phone.getByRole("combobox", { name: "Design" });
    const position = () => phone.evaluate(() => window.scrollY);
    const checkPosition = async (before, action) => {
      const after = await position();
      if (Math.abs(after - before) > 1)
        throw new Error(action + " moved the page from " + before + " to " + after);
    };
    const choose = async name => {
      const before = await position();
      await picker.tap();
      await phone.getByRole("option", { selected: true }).waitFor();
      await checkPosition(before, "Opening the picker");
      await phone.getByRole("option", { name, exact: true }).tap();
      await phone.getByRole("listbox").waitFor({ state: "hidden" });
      await picker.filter({ hasText: name }).waitFor();
      await phone.locator("#playground canvas").waitFor();
      await checkPosition(before, "Selecting " + name);
    };

    await phone.locator("#playground canvas").waitFor();
    await phone.getByRole("button", { name: /^Tulips/ }).tap();
    await phone.locator("#playground-title:focus").waitFor();
    await choose("Ginger cat");
    // At the bottom of the page, switching between 20 and 6 swatches
    // must not change the page height and move the controls.
    await phone.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await choose("Butterfly");
    await choose("Ginger cat");

    const before = await position();
    await phone.getByRole("button", { name: "Chart & DMC threads" }).tap();
    const modal = phone.getByRole("dialog");
    await modal.locator("canvas").waitFor();
    const names = modal.locator("li button [lang]");
    if (await names.evaluateAll(labels => labels.some(el => el.scrollWidth > el.clientWidth + 1)))
      throw new Error("A thread name is truncated on mobile");
    await modal.getByRole("listitem").last().getByRole("button").tap();
    await modal.getByRole("button", { name: "Show all" }).waitFor();
    const visible = await modal.evaluate(dialog => {
      const chart = dialog.querySelector('[aria-describedby="stitch-help"]');
      const bounds = dialog.getBoundingClientRect();
      const rect = chart.getBoundingClientRect();
      return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
    });
    if (!visible) throw new Error("Highlighted stitches are outside the dialog");
    await modal.getByRole("button", { name: "Close", exact: true }).tap();
    await modal.waitFor({ state: "hidden" });
    await checkPosition(before, "Closing the chart");
    return "Touch selection kept the page steady and revealed the highlighted stitches inside the dialog";
  } finally {
    await context.close();
  }
}
