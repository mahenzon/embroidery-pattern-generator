// Run with playwright-cli run-code --filename=scripts/smoke-source.js
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const upload = "http://localhost:8080/upload" + (snapshot ? "?snapshot=1" : "");
  const picker = page.locator("input[type=file]");
  const apply = page.getByRole("button", { name: /^(Применить|Apply)$/ });
  const preview = page.locator("main canvas");
  const errors = [];
  const onError = error => errors.push(error.message);
  page.on("pageerror", onError);
  try {
    await page.goto(upload);
    await page.locator("main :focus").waitFor();
    const data = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 120;
      canvas.height = 60;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#206ca2";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL().split(",")[1];
    });
    const png = Buffer.from(data, "base64");
    const choose = async buffer => {
      await picker.setInputFiles({ name: "sample.png", mimeType: "image/png", buffer });
      await page.getByText(/120 × 60 (пикс|px)/).waitFor();
    };
    const crop = async () => {
      await apply.click();
      await preview.waitFor();
      if (!(await preview.evaluate(canvas => canvas.width === 100 && canvas.height === 50)))
        throw new Error("The selected source did not survive the crop");
    };
    const checkExpired = async () => {
      if (!(await page.evaluate(() => sessionStorage.getItem("patterncraft-original-image")?.startsWith("blob:"))))
        throw new Error("Expected an object URL for the temporary image");
      await page.reload();
      await picker.waitFor({ state: "attached" });
      if (new URL(page.url()).searchParams.has("step"))
        throw new Error("Expired photo did not return to the image picker");
    };
    // Trailing bytes leave the PNG unchanged but force the large-photo path.
    await choose(Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024)]));
    await crop();
    await checkExpired();
    // Aborting the optional small-file copy must leave the decoded image usable.
    await page.evaluate(() => {
      const read = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (blob) {
        FileReader.prototype.readAsDataURL = read;
        read.call(this, blob);
        this.abort();
      };
    });
    await choose(png);
    await checkExpired();
    // Keep room for session metadata but reject the larger base64 write.
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "patterncraft-original-image" && value.startsWith("data:")) {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return set.call(this, key, value);
      };
    });
    await choose(png);
    await crop();
    await checkExpired();
    await choose(png);
    await crop();
    await page.reload();
    await preview.waitFor();
    if (errors.length) throw new Error(errors.join("\n"));
    return "Large photo, FileReader abort, quota recovery, expired crop and size, replacement and reload passed";
  } finally {
    page.off("pageerror", onError);
  }
}
