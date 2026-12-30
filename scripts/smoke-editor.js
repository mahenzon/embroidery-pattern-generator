// Run with playwright-cli run-code --filename=scripts/smoke-editor.js
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const editor = "http://localhost:8080/upload?lang=en" + (snapshot ? "&snapshot=1" : "");
  const button = name => page.getByRole("button", { name, exact: true });
  const expect = (ok, message) => { if (!ok) throw new Error(message); };
  const home = page.getByRole("link", { name: "PatternCraft", exact: true });
  const resume = page.getByRole("link", { name: "Resume editing", exact: true });
  async function resumeAt(step) {
    await home.click();
    await resume.waitFor();
    await resume.click();
    await page.waitForURL(url => url.searchParams.get("step") === step && url.searchParams.get("lang") === "en");
  }
  await page.setViewportSize({ width: 320, height: 768 });
  await page.goto(editor);
  await page.locator("main :focus").waitFor();
  // Dispatch a paste event without using the host clipboard.
  const paste = kind => page.evaluate(async kind => {
    const data = new DataTransfer();
    if (kind === "text") data.setData("text/plain", "ordinary text");
    else if (kind === "file") data.items.add(new File(["text"], "notes.txt"));
    else {
      const canvas = document.createElement("canvas");
      canvas.width = 120;
      canvas.height = 60;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#e31d42";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const blob = kind === "corrupt" ? "broken" : await new Promise(resolve => canvas.toBlob(resolve));
      data.items.add(new File([blob], "pasted.png", { type: kind === "untyped" ? "" : "image/png" }));
    }
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data });
    document.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  }, kind);
  expect(!await paste("text"), "Plain text paste was captured");
  expect(!await paste("file"), "Unrelated clipboard file was captured");
  await button("Examples").click();
  await button("Choose Robot").waitFor();
  expect(!await paste("image"), "The example gallery captured a paste");
  // Hold just this demo selection until changing tabs cancels the request.
  await page.evaluate(() => {
    const fetch = window.fetch;
    window.fetch = function (url, init) {
      if (!String(url).includes("/assets/demo/")) return fetch.apply(this, arguments);
      window.fetch = fetch;
      window.demoRequest = init.signal;
      return new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
      });
    };
  });
  await button("Choose Robot").click();
  await button("Upload").click();
  expect(await page.evaluate(() => window.demoRequest?.aborted), "Changing tabs did not cancel the demo");
  await button("Choose an image").waitFor();
  expect(await paste("corrupt"), "Image paste was ignored");
  await page.locator("main [role=alert]").waitFor();
  expect(await paste("untyped"), "PNG paste with an empty MIME type was ignored");
  await page.getByText("Crop 120 × 60 px", { exact: true }).waitFor();
  await button("Apply").click();
  const width = page.locator("#stitch-width");
  const sizePreview = page.getByLabel("Pattern size preview before thread matching");
  await sizePreview.waitFor();
  await width.fill("96");
  await page.waitForFunction(() => document.querySelector("main canvas")?.width === 96);
  await resumeAt("size");
  await sizePreview.waitFor();
  expect(await width.inputValue() === "96", "The last valid width was lost");
  await sizePreview.evaluate(canvas => {
    canvas.getContext = () => null;
    canvas.dispatchEvent(new Event("contextlost"));
  });
  await button("Try again").waitFor();
  expect(await button("Next").isDisabled(), "A lost preview still allowed navigation");
  await button("Try again").click();
  await sizePreview.waitFor();
  const focused = locator => locator.evaluate(el => el === document.activeElement);
  expect(await focused(width), "Retry lost keyboard focus");
  await width.fill("1501");
  await width.press("Enter");
  await button("Set width to 1500").click();
  expect(await focused(width) && await width.inputValue() === "1500", "Width correction lost focus or value");
  await width.fill("１０２");
  await page.waitForFunction(() => document.querySelector("main canvas")?.width === 102);
  const captured = await width.evaluate(input =>
    !input.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Enter", keyCode: 229, bubbles: true, cancelable: true,
    }))
  );
  expect(!captured, "IME confirmation triggered editor navigation");
  // Dispatch both keys synchronously before the debounced redraw can settle.
  await width.evaluate(input => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "103");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    for (const key of ["Enter", "Escape"])
      input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
  await page.waitForFunction(() => document.querySelector("main canvas")?.width === 103);
  await width.fill("104");
  await width.press("Enter");
  const colors = page.getByText("DMC colors (1)", { exact: true });
  await colors.waitFor();
  await resumeAt("colors");
  await colors.waitFor();
  const chart = page.getByLabel("Pattern in DMC colors");
  expect(await chart.evaluate(canvas => canvas.width === 104), "Resume used stale dimensions");
  const limit = page.getByRole("slider", { name: "Number of DMC colors" });
  await chart.dispatchEvent("contextlost");
  await button("Retry preview").click();
  await chart.waitFor();
  expect(await focused(limit), "Recovering a failed palette lost keyboard focus");
  const checkFrequency = name => page.waitForFunction(label => {
    const el = document.activeElement;
    if (el?.getAttribute("aria-label") !== label) return false;
    const box = el.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === el;
  }, name);
  await button("Adjust DMC 666").press("Enter");
  await checkFrequency("Frequency of DMC 666");
  await button("Exclude DMC 666").click();
  await page.getByText("This pattern has no stitches.", { exact: false }).waitFor();
  await button("Restore all threads").click();
  await colors.waitFor();
  expect(await focused(limit), "Recovering an empty pattern lost keyboard focus");
  await button("Русский").click();
  await button("Настроить DMC 666").click();
  await checkFrequency("Частота цвета DMC 666");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Palette overflows on mobile");
  await button("Далее").click();
  await page.locator("main [aria-describedby=stitch-help]").waitFor();
  await button("Назад").click();
  await button("Настроить DMC 666").waitFor();
  // Give any outstanding focus request a frame to replay on remount.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.locator("main [role=group][tabindex='-1']:focus").count() === 1, "Back replayed a previous DMC jump");
  return "Paste, resume, preview recovery, IME entry and bilingual DMC navigation passed";
}
